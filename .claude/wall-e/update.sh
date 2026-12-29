#!/usr/bin/env bash
# Updates the WALL-E workflow files of this project from GitHub.
# Usage: update.sh [--keep | --overwrite]
#   --keep       update everything except the files edited in this project
#   --overwrite  update everything, the files edited in this project included
# The first line of the output is the outcome, the next ones are the files concerned:
#   current | updated <old> <new> | local-changes | uncommitted | skipped <reason>

SOURCE="${WALLE_SOURCE:-https://github.com/91kr7/wall-e.git}"
VERSION=.claude/wall-e/version

skip() { echo "skipped $1"; exit 0; }

# The workflow files of a commit of the source.
files_of() { git -C "$work/source" ls-tree -r --name-only "$1" -- .claude/agents .claude/commands .claude/wall-e; }
hash_in() { git -C "$work/source" rev-parse -q --verify "$1:$2" 2>/dev/null; }
hash_here() { [ -f "$1" ] && git hash-object --no-filters "$1"; }
listed() { printf '%s\n' "$2" | grep -qxF -- "$1"; }

main() {
  mode="${1:-}"
  case "$mode" in '' | --keep | --overwrite) ;; *) skip "unknown option $mode" ;; esac
  export GIT_TERMINAL_PROMPT=0

  root=$(git rev-parse --show-toplevel 2>/dev/null) || skip "not a git repository"
  cd "$root" || skip "not a git repository"
  origin=$(git remote get-url origin 2>/dev/null)
  [ "${origin%.git}" = "${SOURCE%.git}" ] && skip "this is the source repository"

  new=$(git ls-remote "$SOURCE" refs/heads/main 2>/dev/null | cut -f1)
  [ -n "$new" ] || skip "GitHub cannot be reached"
  old=$(cat "$VERSION" 2>/dev/null)
  if [ "$new" = "$old" ]; then echo current; exit 0; fi

  work=$(mktemp -d) || skip "no temporary folder"
  trap 'rm -rf "$work"' EXIT
  git clone -q "$SOURCE" "$work/source" 2>/dev/null || skip "the download failed"
  new=$(git -C "$work/source" rev-parse origin/main) || skip "the download failed"
  files=$(files_of "$new")
  listed .claude/commands/wall-e.md "$files" || skip "the source has no .claude folder"

  # With no known version, every file that differs counts as edited here.
  old_files=
  if [ -n "$old" ] && git -C "$work/source" cat-file -e "$old^{commit}" 2>/dev/null; then
    old_files=$(files_of "$old")
  fi

  edited= changed=
  while IFS= read -r file; do
    [ -n "$file" ] || continue
    here=$(hash_here "$file") theirs=$(hash_in "$new" "$file") before=$(hash_in "${old:-none}" "$file")
    [ "$here" = "$theirs" ] && continue
    changed="$changed$file"$'\n'
    [ "$here" = "$before" ] || edited="$edited$file"$'\n'
  done <<<"$(printf '%s\n%s\n' "$files" "$old_files" | sort -u)"

  # A file that is new in the source and missing here is not an edit.
  if [ -n "$edited" ]; then
    edited=$(while IFS= read -r file; do
      [ -n "$file" ] || continue
      if [ ! -f "$file" ] && ! listed "$file" "$old_files"; then continue; fi
      echo "$file"
    done <<<"$edited")
  fi

  if [ -n "$edited" ] && [ -z "$mode" ]; then
    echo local-changes; echo "$edited"; exit 0
  fi
  if [ "$mode" = --overwrite ] && [ -n "$edited" ]; then
    dirty=$(while IFS= read -r file; do git status --porcelain -- "$file"; done <<<"$edited")
    if [ -n "$dirty" ]; then echo uncommitted; echo "$dirty"; exit 0; fi
  fi

  written=
  while IFS= read -r file; do
    [ -n "$file" ] || continue
    [ "$mode" = --keep ] && listed "$file" "$edited" && continue
    if listed "$file" "$files"; then
      mkdir -p "$(dirname "$file")"
      # Never written in place: this script can be one of the files.
      cp "$work/source/$file" "$file.wall-e-new" && mv -f "$file.wall-e-new" "$file"
    else
      rm -f "$file"
    fi
    written="$written$file"$'\n'
  done <<<"$changed"
  echo "$new" >"$VERSION"
  echo "updated ${old:-none} $new"
  printf '%s' "$written"
}

main "$@"
exit
