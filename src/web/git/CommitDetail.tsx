import { useEffect, useRef, useState } from 'react';
import { ListBox, ListBoxItem, type Selection } from 'react-aria-components';
import { ErrorMessage } from '../feedback/ErrorMessage';
import { ProgressIndicator } from '../feedback/ProgressIndicator';
import { ArrowLeftIcon } from '../icons/Icons';
import { fileItemClassName, KIND_LABEL, useSelectedFileInView } from './ChangesTab';
import { formatCommitDate } from './commit-format';
import { useCommitFiles, type CommitFile } from './commit-files-store';
import { DiffView } from './DiffView';
import { useCommitFileDiff } from './diff-store';
import type { Commit } from './history-store';

const pathText = ({ path, oldPath }: CommitFile) => (oldPath === undefined ? path : `${oldPath} → ${path}`);

function FileList({ files, selected, onSelect }: { files: CommitFile[]; selected?: CommitFile; onSelect: (file: CommitFile) => void }) {
  if (files.length === 0) return <p className="git-explorer-message">No files changed</p>;
  return (
    <ListBox
      className="commit-files"
      aria-label="Changed files"
      selectionMode="single"
      disallowEmptySelection
      selectedKeys={selected === undefined ? [] : [selected.path]}
      onSelectionChange={(keys: Selection) => {
        const file = keys === 'all' ? undefined : files.find((candidate) => keys.has(candidate.path));
        if (file !== undefined) onSelect(file);
      }}
    >
      {files.map((file) => (
        <ListBoxItem key={file.path} id={file.path} textValue={pathText(file)} className={fileItemClassName}>
          <span className="changes-file-path" title={pathText(file)}>
            {pathText(file)}
          </span>
          {file.binary && <span className="changes-kind">Binary</span>}
          <span className={`changes-kind changes-kind-${file.kind}`}>{KIND_LABEL[file.kind]}</span>
        </ListBoxItem>
      ))}
    </ListBox>
  );
}

export function CommitDetail({ root, commit, onBack }: { root: string; commit: Commit; onBack: () => void }) {
  const files = useCommitFiles(root, commit.hash);
  const [selected, setSelected] = useState<CommitFile>();
  const backRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const diff = useCommitFileDiff(root, commit.hash, selected);
  useSelectedFileInView(listRef, diff.status === 'idle' ? undefined : selected);

  useEffect(() => backRef.current?.focus(), []);

  return (
    <div className="changes-tab commit-detail">
      <div className="commit-detail-bar">
        <button ref={backRef} type="button" className="button-neutral" onClick={onBack}>
          <ArrowLeftIcon />
          Back
        </button>
        <span className="mono-chip" title={commit.hash}>
          {commit.shortHash}
        </span>
      </div>
      <div className="changes-list commit-summary" ref={listRef}>
        <p className="commit-message">{commit.message}</p>
        <p className="commit-meta">
          {commit.author} · {formatCommitDate(commit.date)}
        </p>
        {files.status === 'loading' && <ProgressIndicator className="git-explorer-message" />}
        {files.status === 'error' && <ErrorMessage className="git-explorer-error">{files.message}</ErrorMessage>}
        {files.status === 'loaded' && <FileList files={files.files} selected={selected} onSelect={setSelected} />}
      </div>
      {diff.status !== 'idle' && (
        <div className="changes-diff">
          {diff.status === 'loading' && <ProgressIndicator />}
          {diff.status === 'error' && <ErrorMessage>{diff.message}</ErrorMessage>}
          {diff.status === 'loaded' && <DiffView diff={diff.diff} />}
        </div>
      )}
    </div>
  );
}
