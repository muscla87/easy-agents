-- Migration 004: Add title column to workspaces
ALTER TABLE workspaces ADD COLUMN title TEXT;
