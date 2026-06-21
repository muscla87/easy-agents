-- Migration 003: Multi-line review comment ranges

-- Step 1: Create new table with range columns
CREATE TABLE review_comments_new (
  id           TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  file_path    TEXT NOT NULL,
  start_line   INTEGER NOT NULL CHECK (start_line > 0),
  start_side   TEXT    NOT NULL CHECK (start_side IN ('old', 'new')),
  end_line     INTEGER NOT NULL CHECK (end_line > 0),
  end_side     TEXT    NOT NULL CHECK (end_side IN ('old', 'new')),
  comment_text TEXT NOT NULL CHECK (comment_text != ''),
  status       TEXT NOT NULL DEFAULT 'Draft' CHECK (status IN ('Draft', 'Sent')),
  created_at   TEXT NOT NULL,
  sent_at      TEXT,
  CHECK (start_side != end_side OR end_line >= start_line)
);

-- Step 2: Back-fill existing rows (start_line = end_line = line_number, sides = 'new')
INSERT INTO review_comments_new
  SELECT id, workspace_id, file_path,
         line_number, 'new', line_number, 'new',
         comment_text, status, created_at, sent_at
  FROM review_comments;

-- Step 3: Replace old table
DROP TABLE review_comments;
ALTER TABLE review_comments_new RENAME TO review_comments;

-- Step 4: Recreate index
CREATE INDEX idx_review_comments_workspace_status
  ON review_comments (workspace_id, status);
