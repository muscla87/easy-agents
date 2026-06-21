export function formatLineRef(comment: {
  startLine: number;
  startSide: string;
  endLine: number;
  endSide: string;
}): string {
  if (comment.startLine === comment.endLine && comment.startSide === comment.endSide) {
    return `L${comment.startLine}`;
  }
  return `L${comment.startLine}-L${comment.endLine}`;
}
