import React, { useEffect, useState, useCallback } from 'react';
import type { WorkspaceWithPR, FileTreeNode } from '@shared/types/entities.js';
import { errorMessage } from '../../lib/ipc-error.js';

interface FileExplorerProps {
  workspace: WorkspaceWithPR;
}

interface TreeItemProps {
  node: FileTreeNode;
  worktreePath: string;
  expanded: Set<string>;
  childMap: Map<string, FileTreeNode[]>;
  onToggle: (node: FileTreeNode) => void;
  level: number;
}

function TreeItem({
  node,
  worktreePath,
  expanded,
  childMap,
  onToggle,
  level,
}: TreeItemProps): React.ReactElement {
  const isDirectory = node.type === 'directory';
  const isExpanded = expanded.has(node.relativePath);
  const childNodes = childMap.get(node.relativePath) ?? [];

  function handleKeyDown(e: React.KeyboardEvent<HTMLDivElement>): void {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      e.stopPropagation();
      if (isDirectory) onToggle(node);
    }
  }

  return (
    <div
      role="treeitem"
      aria-expanded={isDirectory ? isExpanded : undefined}
      aria-label={node.name}
      tabIndex={0}
      onClick={(e) => { e.stopPropagation(); if (isDirectory) onToggle(node); }}
      onKeyDown={handleKeyDown}
    >
      <div
        className={`file-explorer__item file-explorer__item--level-${level}`}
        style={{ paddingLeft: `${level * 16 + 8}px` }}
      >
        <span className="file-explorer__item-icon" aria-hidden="true">
          {isDirectory ? (isExpanded ? '📂' : '📁') : '📄'}
        </span>
        <span className="file-explorer__item-name">{node.name}</span>
        {isDirectory && node.childCount !== undefined && node.childCount > 0 && (
          <span className="file-explorer__item-count" aria-hidden="true">
            ({node.childCount})
          </span>
        )}
      </div>
      {isDirectory && isExpanded && childNodes.length > 0 && (
        <div role="group">
          {childNodes.map((child) => (
            <TreeItem
              key={child.relativePath}
              node={child}
              worktreePath={worktreePath}
              expanded={expanded}
              childMap={childMap}
              onToggle={onToggle}
              level={level + 1}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export function FileExplorer({ workspace }: FileExplorerProps): React.ReactElement {
  const [nodes, setNodes] = useState<FileTreeNode[]>([]);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [childMap, setChildMap] = useState<Map<string, FileTreeNode[]>>(new Map());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    setError(null);
    setNodes([]);
    setExpanded(new Set());
    setChildMap(new Map());

    window.api.fs
      .listDirectory({ worktreePath: workspace.worktreePath, relativePath: '' })
      .then((result) => {
        setNodes(result);
        setLoading(false);
      })
      .catch((err: unknown) => {
        setError(errorMessage(err));
        setLoading(false);
      });
  }, [workspace.worktreePath]);

  const handleToggle = useCallback(
    (node: FileTreeNode) => {
      const path = node.relativePath;

      if (expanded.has(path)) {
        // Collapse
        setExpanded((prev) => {
          const next = new Set(prev);
          next.delete(path);
          return next;
        });
      } else {
        // Expand — load children if not yet cached
        if (!childMap.has(path)) {
          window.api.fs
            .listDirectory({ worktreePath: workspace.worktreePath, relativePath: path })
            .then((result) => {
              setChildMap((prev) => new Map(prev).set(path, result));
              setExpanded((prev) => new Set(prev).add(path));
            })
            .catch((err: unknown) => {
              setError(errorMessage(err));
            });
        } else {
          setExpanded((prev) => new Set(prev).add(path));
        }
      }
    },
    [expanded, childMap, workspace.worktreePath],
  );

  if (loading) {
    return (
      <div className="file-explorer file-explorer--loading" aria-live="polite" aria-busy="true">
        Loading files...
      </div>
    );
  }

  if (error !== null) {
    return (
      <div className="file-explorer file-explorer--error" role="alert">
        Failed to load files: {error}
      </div>
    );
  }

  return (
    <div className="file-explorer" role="tree" aria-label={`File tree for ${workspace.branchName}`}>
      {nodes.map((node) => (
        <TreeItem
          key={node.relativePath}
          node={node}
          worktreePath={workspace.worktreePath}
          expanded={expanded}
          childMap={childMap}
          onToggle={handleToggle}
          level={0}
        />
      ))}
    </div>
  );
}
