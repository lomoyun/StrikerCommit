use crate::models::{FileChange, SessionTurn};

#[derive(Debug, Clone, Copy)]
pub struct SessionMetrics {
    pub file_count: u32,
    pub additions: u32,
    pub deletions: u32,
    pub turn_count: u32,
}

impl SessionMetrics {
    pub fn from_changes_and_turns(changes: &[FileChange], turns: &[SessionTurn]) -> Self {
        Self {
            file_count: changes.len() as u32,
            additions: changes.iter().map(|change| change.additions).sum(),
            deletions: changes.iter().map(|change| change.deletions).sum(),
            turn_count: turns.len() as u32,
        }
    }
}
