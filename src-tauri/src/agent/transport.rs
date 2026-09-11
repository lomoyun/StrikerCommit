use std::future::Future;
use std::pin::Pin;

use tokio::io::{AsyncBufRead, AsyncBufReadExt, AsyncWrite, AsyncWriteExt};

use crate::agent::protocol::{encode_envelope, parse_envelope, AgentProtocolEnvelope};
use crate::error::AppError;

pub type TransportFuture<'a, T> = Pin<Box<dyn Future<Output = Result<T, AppError>> + Send + 'a>>;

pub trait AgentTransport: Send {
    fn send<'a>(&'a mut self, envelope: &'a AgentProtocolEnvelope) -> TransportFuture<'a, ()>;
    fn receive(&mut self) -> TransportFuture<'_, AgentProtocolEnvelope>;
}

pub struct JsonLinesStdioTransport<R, W> {
    reader: R,
    writer: W,
}

impl<R, W> JsonLinesStdioTransport<R, W> {
    pub fn new(reader: R, writer: W) -> Self {
        Self { reader, writer }
    }
}

impl<R, W> AgentTransport for JsonLinesStdioTransport<R, W>
where
    R: AsyncBufRead + Unpin + Send,
    W: AsyncWrite + Unpin + Send,
{
    fn send<'a>(&'a mut self, envelope: &'a AgentProtocolEnvelope) -> TransportFuture<'a, ()> {
        Box::pin(async move {
            self.writer
                .write_all(&encode_envelope(envelope)?)
                .await
                .map_err(process_io_error)?;
            self.writer.flush().await.map_err(process_io_error)
        })
    }

    fn receive(&mut self) -> TransportFuture<'_, AgentProtocolEnvelope> {
        Box::pin(async move {
            let mut line = Vec::new();
            let read = self
                .reader
                .read_until(b'\n', &mut line)
                .await
                .map_err(process_io_error)?;
            if read == 0 {
                return Err(AppError::agent_process(
                    "Agent process closed its output",
                    "stdout reached EOF",
                ));
            }
            parse_envelope(&line)
        })
    }
}

fn process_io_error(error: std::io::Error) -> AppError {
    AppError::agent_process("Agent process communication failed", error.to_string())
}

#[cfg(test)]
mod tests {
    use tokio::io::{duplex, BufReader};

    use super::*;
    use crate::agent::protocol::AgentProtocolPayload;

    #[tokio::test]
    async fn json_lines_transport_reads_and_writes_one_envelope() {
        let (left, right) = duplex(4096);
        let (left_read, left_write) = tokio::io::split(left);
        let (right_read, right_write) = tokio::io::split(right);
        let mut sender = JsonLinesStdioTransport::new(BufReader::new(left_read), left_write);
        let mut receiver = JsonLinesStdioTransport::new(BufReader::new(right_read), right_write);
        let envelope =
            AgentProtocolEnvelope::new("heartbeat-1".into(), AgentProtocolPayload::Heartbeat);
        sender.send(&envelope).await.expect("send should work");
        let received = receiver.receive().await.expect("receive should work");
        assert_eq!(envelope, received);
    }
}
