#!/usr/bin/env bash
# @file scripts/prompts-update.sh
# @brief Updates bundled PI-useReq prompt resources from the latest published stable PI-Prompts GitHub release.
# @details Operator-only synchronization tool that acquires an atomic lock,
#     fails closed on any leftover incomplete transaction marker, clones the
#     PI-Prompts repository (`master` branch), resolves strictly the latest
#     published stable GitHub release (`draft === false`, `prerelease === false`,
#     canonical `vX.Y.Z` tag whose commit is an ancestor of `origin/master` and
#     matches manifest `promptVersion`), performs strict 3-component numeric
#     semver comparison (`unknown` only when the version marker is missing or
#     empty; equal or downgrade exits 0 with a local-drift warning if drift is
#     detected), runs offline contract verification via
#     `node scripts/verify-prompts-contract.mjs --source <cloned_dir> --json`
#     before mutating `src/resources/`, stages `instructions`, `prompts`,
#     `templates`, `src/resources/pi-prompts-contract.json`, and
#     `src/resources/pi-prompts-version.txt` outside the target directories,
#     retains backups until the single verified commit completes, restores
#     targets and index cleanly on any failure, and commits strictly the
#     authorized synchronization paths on the current branch.
# @satisfies DES-022, REQ-379, REQ-380, REQ-381, REQ-382, REQ-383, REQ-384, REQ-396, REQ-397, REQ-398, REQ-399, REQ-751, REQ-752, REQ-753, REQ-754, REQ-755, REQ-756

set -euo pipefail

PROMPTS_REPO_URL_PRIMARY="${PROMPTS_REPO_URL_PRIMARY:-https://github.com/Ogekuri/PI-Prompts.git}"
PROMPTS_REPO_URL_FALLBACK="${PROMPTS_REPO_URL_FALLBACK:-https://github.com/Ogekuri/PI-Prompts}"
PROMPTS_RELEASE_API_URL="${PROMPTS_RELEASE_API_URL:-https://api.github.com/repos/Ogekuri/PI-Prompts/releases/latest}"
PROMPTS_BRANCH="master"

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"
TARGET_ROOT="${REPO_ROOT}/src/resources"
VERIFY_CONTRACT_SCRIPT="${PROMPTS_VERIFY_CONTRACT_SCRIPT:-${REPO_ROOT}/scripts/verify-prompts-contract.mjs}"

## @brief Stores the PI-Prompts version marker path relative to the repository root.
## @satisfies REQ-396, REQ-399
PROMPTS_VERSION_REL="src/resources/pi-prompts-version.txt"

## @brief Stores the synchronized PI-Prompts contract manifest path relative to the repository root.
## @satisfies REQ-399, REQ-753
PROMPTS_CONTRACT_REL="src/resources/pi-prompts-contract.json"

## @brief Stores the ordered `upstream-relative:target-relative` synchronization pairs.
## @satisfies REQ-381, REQ-382, REQ-383
SYNC_SPECS=(
  "src/instructions:src/resources/instructions"
  "src/prompts:src/resources/prompts"
  "src/templates:src/resources/templates"
)

WORK_DIR=""
LOCK_DIR=""
LOCK_ACQUIRED=0
TX_MARKER=""
TX_ACTIVE=0
BACKUP_ROOT=""
STAGING_ROOT=""
TARGET_REL_PATHS=(
  "src/resources/instructions"
  "src/resources/prompts"
  "src/resources/templates"
  "${PROMPTS_CONTRACT_REL}"
  "${PROMPTS_VERSION_REL}"
)

## @brief Writes one progress message to stdout.
log() {
  printf '%s\n' "$*"
}

## @brief Writes one warning message to stderr without aborting.
warn() {
  printf 'WARNING: %s\n' "$*" >&2
}

## @brief Aborts the updater with one deterministic diagnostic.
fail() {
  printf 'ERROR: %s\n' "$*" >&2
  exit 1
}

## @brief Restores backed-up transaction targets and git index on mid-transaction failure.
## @satisfies REQ-399
rollback_transaction() {
  local rollback_failed=0
  local spec target_rel target_abs backup_dir
  for spec in "${SYNC_SPECS[@]}"; do
    target_rel="${spec#*:}"
    target_abs="${REPO_ROOT}/${target_rel}"
    backup_dir="${BACKUP_ROOT}/${target_rel}"
    if [ -d "${backup_dir}" ]; then
      rm -rf "${target_abs}" || rollback_failed=1
      mkdir -p "$(dirname "${target_abs}")" || rollback_failed=1
      mv "${backup_dir}" "${target_abs}" || rollback_failed=1
    elif [ -e "${BACKUP_ROOT}/${target_rel}.absent" ]; then
      rm -rf "${target_abs}" || rollback_failed=1
    fi
  done

  local file_rel file_abs backup_file
  for file_rel in "${PROMPTS_CONTRACT_REL}" "${PROMPTS_VERSION_REL}"; do
    file_abs="${REPO_ROOT}/${file_rel}"
    backup_file="${BACKUP_ROOT}/${file_rel}"
    if [ -f "${backup_file}" ]; then
      mkdir -p "$(dirname "${file_abs}")" || rollback_failed=1
      mv "${backup_file}" "${file_abs}" || rollback_failed=1
    elif [ -e "${BACKUP_ROOT}/${file_rel}.absent" ]; then
      rm -f "${file_abs}" || rollback_failed=1
    fi
  done

  if ! git -C "${REPO_ROOT}" reset --quiet -- "${TARGET_REL_PATHS[@]}" >/dev/null 2>&1; then
    rollback_failed=1
  fi

  if [ "${rollback_failed}" -eq 0 ] && [ -n "${TX_MARKER}" ] && [ -f "${TX_MARKER}" ]; then
    rm -f "${TX_MARKER}" || rollback_failed=1
  fi

  if [ "${rollback_failed}" -ne 0 ]; then
    printf 'ERROR: Rollback encountered an error; inspect %s and repository status manually.\n' "${TX_MARKER}" >&2
  fi
}

## @brief Cleans up temporary directories, rolls back active transactions on error, and releases the lock.
## @satisfies REQ-399
cleanup() {
  local exit_code=$?
  if [ "${TX_ACTIVE}" -eq 1 ]; then
    rollback_transaction
    TX_ACTIVE=0
  fi
  if [ -n "${WORK_DIR}" ] && [ -d "${WORK_DIR}" ]; then
    rm -rf "${WORK_DIR}"
  fi
  if [ "${LOCK_ACQUIRED}" -eq 1 ] && [ -n "${LOCK_DIR}" ] && [ -d "${LOCK_DIR}" ]; then
    rmdir "${LOCK_DIR}" 2>/dev/null || rm -rf "${LOCK_DIR}"
    LOCK_ACQUIRED=0
  fi
  exit "${exit_code}"
}

## @brief Verifies that one required external tool is available.
require_tool() {
  command -v "$1" >/dev/null 2>&1 || fail "Required tool not found: $1"
}

## @brief Reads one stored PI-Prompts version marker file.
## @satisfies REQ-396
read_version_file() {
  local marker_path="$1"
  local version=""
  if [ -f "${marker_path}" ] && [ -s "${marker_path}" ]; then
    version="$(head -n 1 "${marker_path}" | tr -d '[:space:]' || true)"
  fi
  if [ -z "${version}" ]; then
    version="unknown"
  fi
  printf '%s\n' "${version}"
}

## @brief Compares stored and resolved 3-component numeric semver versions via Node.
## @details Emits `upgrade`, `equal`, or `downgrade` on stdout, or exits non-zero
##     when either version violates canonical 3-component semver (except `unknown`
##     for `stored_version`).
## @satisfies REQ-398, REQ-751
compare_semver_versions() {
  local stored_version="$1"
  local latest_version="$2"
  node -e '
    const [storedRaw, latestRaw] = process.argv.slice(1);
    const semverRe = /^v?(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
    const latestMatch = semverRe.exec(latestRaw);
    if (!latestMatch) {
      console.error(`Invalid resolved release version (expected vX.Y.Z): ${latestRaw}`);
      process.exit(2);
    }
    if (storedRaw === "unknown") {
      console.log("upgrade");
      process.exit(0);
    }
    const storedMatch = semverRe.exec(storedRaw);
    if (!storedMatch) {
      console.error(`Invalid stored version in marker (expected unknown or vX.Y.Z): ${storedRaw}`);
      process.exit(2);
    }
    const a = storedMatch.slice(1, 4).map(Number);
    const b = latestMatch.slice(1, 4).map(Number);
    for (let i = 0; i < 3; i += 1) {
      if (b[i] > a[i]) {
        console.log("upgrade");
        process.exit(0);
      }
      if (b[i] < a[i]) {
        console.log("downgrade");
        process.exit(0);
      }
    }
    console.log("equal");
  ' "${stored_version}" "${latest_version}"
}

## @brief Verifies that no unrelated pre-existing staged changes exist in the git index.
## @satisfies REQ-753
ensure_no_unrelated_staged_changes() {
  git -C "${REPO_ROOT}" diff --cached --name-only >/dev/null 2>&1 \
    || fail "Unable to inspect pre-existing staged changes in the git index."

  local staged_path target_rel allowed
  while IFS= read -r -d '' staged_path; do
    [ -n "${staged_path}" ] || continue
    allowed=0
    for target_rel in "${TARGET_REL_PATHS[@]}"; do
      if [ "${staged_path}" = "${target_rel}" ] || [[ "${staged_path}" == "${target_rel}/"* ]]; then
        allowed=1
        break
      fi
    done
    if [ "${allowed}" -eq 0 ]; then
      fail "Refusing to update bundled prompts while unrelated staged changes exist in the git index: ${staged_path}"
    fi
  done < <(git -C "${REPO_ROOT}" diff --cached --name-only -z)
}

## @brief Checks for local bundled-resource drift when skipping an equal/downgrade update.
## @satisfies REQ-751
warn_if_local_drift() {
  local repository="$1"
  local drift_reasons=""
  local git_status_out=""
  git_status_out="$(git -C "${REPO_ROOT}" status --porcelain -- "${TARGET_REL_PATHS[@]}" 2>/dev/null || true)"
  if [ -n "${git_status_out}" ]; then
    drift_reasons="uncommitted local modifications in src/resources"
  fi

  local diff_detected=0
  local spec source_rel target_rel
  for spec in "${SYNC_SPECS[@]}"; do
    source_rel="${spec%%:*}"
    target_rel="${spec#*:}"
    if [ ! -d "${REPO_ROOT}/${target_rel}" ] || ! diff -qr "${repository}/${source_rel}" "${REPO_ROOT}/${target_rel}" >/dev/null 2>&1; then
      diff_detected=1
      break
    fi
  done
  if [ "${diff_detected}" -eq 0 ]; then
    if [ -f "${repository}/pi-prompts-contract.json" ]; then
      if [ ! -f "${REPO_ROOT}/${PROMPTS_CONTRACT_REL}" ] || ! cmp -s "${repository}/pi-prompts-contract.json" "${REPO_ROOT}/${PROMPTS_CONTRACT_REL}"; then
        diff_detected=1
      fi
    elif [ -f "${REPO_ROOT}/${PROMPTS_CONTRACT_REL}" ]; then
      diff_detected=1
    fi
  fi

  if [ "${diff_detected}" -eq 1 ]; then
    if [ -n "${drift_reasons}" ]; then
      drift_reasons="${drift_reasons}; local bundled resources differ from resolved release"
    else
      drift_reasons="local bundled resources differ from resolved release"
    fi
  fi

  if [ -n "${drift_reasons}" ]; then
    warn "Local bundled-resource drift detected (${drift_reasons})."
  fi
}

## @brief Clones the upstream PI-Prompts master branch into one target directory.
## @satisfies REQ-379
clone_upstream() {
  local destination="$1"
  rm -rf "${destination}"
  if git clone --quiet --no-checkout --branch "${PROMPTS_BRANCH}" "${PROMPTS_REPO_URL_PRIMARY}" "${destination}" 2>/dev/null; then
    printf '%s\n' "${PROMPTS_REPO_URL_PRIMARY}"
    return 0
  fi
  log "Primary clone failed, retrying with the fallback repository URL ..." >&2
  rm -rf "${destination}"
  if git clone --quiet --no-checkout --branch "${PROMPTS_BRANCH}" "${PROMPTS_REPO_URL_FALLBACK}" "${destination}" 2>/dev/null; then
    printf '%s\n' "${PROMPTS_REPO_URL_FALLBACK}"
    return 0
  fi
  fail "Unable to clone PI-Prompts from ${PROMPTS_REPO_URL_PRIMARY} or ${PROMPTS_REPO_URL_FALLBACK}."
}

## @brief Resolves strictly the published stable GitHub `releases/latest` tag reachable from `origin/master`.
## @details Parses the GitHub Releases JSON payload with `node` (never regex/sed),
##     rejects drafts, prereleases, non-canonical tags, missing tags, and any
##     tag whose commit is not an ancestor of `origin/master`. Never falls back
##     to loose tags or branch heads.
## @satisfies REQ-380
resolve_stable_release_tag() {
  local repository="$1"
  local upstream_branch_ref="refs/remotes/origin/${PROMPTS_BRANCH}"
  if ! git -C "${repository}" rev-parse --verify --quiet "${upstream_branch_ref}^{commit}" >/dev/null 2>&1; then
    upstream_branch_ref="refs/heads/${PROMPTS_BRANCH}"
  fi

  local api_payload=""
  api_payload="$(curl -fsSL --max-time 20 "${PROMPTS_RELEASE_API_URL}" 2>/dev/null)" \
    || fail "Unable to fetch latest published GitHub release from ${PROMPTS_RELEASE_API_URL}."

  local release_tag=""
  release_tag="$(node -e '
    const fs = require("node:fs");
    const raw = fs.readFileSync(0, "utf8");
    let data;
    try {
      data = JSON.parse(raw);
    } catch {
      console.error("GitHub releases/latest response is not valid JSON.");
      process.exit(1);
    }
    if (!data || typeof data !== "object" || Array.isArray(data)) {
      console.error("GitHub releases/latest response is not a JSON object.");
      process.exit(1);
    }
    if (data.draft !== false) {
      console.error("Refusing draft GitHub release (draft must be false).");
      process.exit(1);
    }
    if (data.prerelease !== false) {
      console.error("Refusing prerelease GitHub release (prerelease must be false).");
      process.exit(1);
    }
    if (typeof data.tag_name !== "string" || !/^v(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(data.tag_name)) {
      console.error(`Refusing non-canonical GitHub release tag_name: ${String(data.tag_name)}`);
      process.exit(1);
    }
    console.log(data.tag_name);
  ' <<< "${api_payload}")" || fail "Failed to validate published stable GitHub release metadata."

  git -C "${repository}" rev-parse --verify --quiet "refs/tags/${release_tag}^{commit}" >/dev/null 2>&1 \
    || fail "Published release tag ${release_tag} does not exist in cloned PI-Prompts repository."

  git -C "${repository}" merge-base --is-ancestor "refs/tags/${release_tag}^{commit}" "${upstream_branch_ref}" 2>/dev/null \
    || fail "Published release tag ${release_tag} is not an ancestor of origin/${PROMPTS_BRANCH}."

  printf '%s\n' "${release_tag}"
}

## @brief Verifies manifest `promptVersion` matches the resolved release tag.
## @satisfies REQ-380
verify_manifest_matches_tag() {
  local repository="$1"
  local release_tag="$2"
  local manifest_path="${repository}/pi-prompts-contract.json"
  [ -f "${manifest_path}" ] || fail "Upstream release ${release_tag} is missing pi-prompts-contract.json."
  [ ! -L "${manifest_path}" ] || fail "Upstream pi-prompts-contract.json must not be a symbolic link."

  node -e '
    const fs = require("node:fs");
    const [manifestPath, tagName] = process.argv.slice(1);
    const parsed = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
    if (!parsed || typeof parsed.promptVersion !== "string") {
      console.error("Manifest pi-prompts-contract.json is missing string promptVersion.");
      process.exit(1);
    }
    const expectedTag = `v${parsed.promptVersion}`;
    if (expectedTag !== tagName) {
      console.error(`Manifest promptVersion (${parsed.promptVersion}) does not match release tag (${tagName}).`);
      process.exit(1);
    }
  ' "${manifest_path}" "${release_tag}" || fail "Upstream manifest promptVersion mismatch for tag ${release_tag}."
}

## @brief Copies one upstream directory into the external staging area preserving timestamps.
## @satisfies REQ-381, REQ-382, REQ-383, REQ-384
stage_directory() {
  local source_dir="$1"
  local staged_dir="$2"

  [ -d "${source_dir}" ] || fail "Upstream directory not found: ${source_dir}"
  rm -rf "${staged_dir}"
  mkdir -p "${staged_dir}"

  local relative_path destination parent_dir copied=0
  while IFS= read -r -d '' relative_path; do
    relative_path="${relative_path#./}"
    [ -n "${relative_path}" ] || continue
    destination="${staged_dir}/${relative_path}"
    parent_dir="$(dirname "${destination}")"
    mkdir -p "${parent_dir}"
    cp -p "${source_dir}/${relative_path}" "${destination}"
    copied=$((copied + 1))
  done < <(cd "${source_dir}" && find . -type f -print0)

  printf '%s\n' "${copied}"
}

## @brief Commits the synchronized bundled prompt resources on the current branch.
## @satisfies REQ-753, REQ-754, REQ-755, REQ-756
commit_update() {
  local stored_version="$1"
  local latest_version="$2"

  ensure_no_unrelated_staged_changes

  git -C "${REPO_ROOT}" add -A -- "${TARGET_REL_PATHS[@]}" \
    || fail "Unable to stage the synchronized prompt resources."

  local diff_rc=0
  git -C "${REPO_ROOT}" diff --cached --quiet -- "${TARGET_REL_PATHS[@]}" || diff_rc=$?
  if [ "${diff_rc}" -eq 0 ]; then
    log "No synchronized content changed; skipping the prompt-resource commit."
    return 0
  elif [ "${diff_rc}" -ne 1 ]; then
    fail "Unable to inspect staged diff for the synchronized prompt resources (exit ${diff_rc})."
  fi

  local commit_subject="change(prompts): Update bundled prompts from ${stored_version} to ${latest_version} [useReq]"
  git -C "${REPO_ROOT}" commit --quiet --only \
    -m "${commit_subject}" -- "${TARGET_REL_PATHS[@]}" \
    || fail "Unable to commit the synchronized prompt resources."
  log "Committed: ${commit_subject}"
}

## @brief Executes one full operator-only bundled-resource update run.
## @satisfies DES-022, REQ-379, REQ-380, REQ-381, REQ-382, REQ-383, REQ-384, REQ-396, REQ-397, REQ-398, REQ-399, REQ-751, REQ-752, REQ-753, REQ-754, REQ-755, REQ-756
main() {
  require_tool git
  require_tool node
  require_tool curl
  require_tool find
  require_tool mkdir
  require_tool cp
  require_tool diff
  require_tool cmp

  [ "$(git -C "${REPO_ROOT}" rev-parse --is-inside-work-tree 2>/dev/null)" = "true" ] \
    || fail "Repository root is not inside a git work tree: ${REPO_ROOT}"

  local git_dir
  git_dir="$(git -C "${REPO_ROOT}" rev-parse --absolute-git-dir 2>/dev/null)" \
    || fail "Unable to resolve git directory for ${REPO_ROOT}"

  LOCK_DIR="${git_dir}/prompts-update.lock"
  TX_MARKER="${git_dir}/prompts-update.tx-in-progress"

  if ! mkdir "${LOCK_DIR}" 2>/dev/null; then
    fail "Another prompts-update run holds the lock (${LOCK_DIR}). If no update is running, inspect repository status and remove the stale lock directory manually."
  fi
  LOCK_ACQUIRED=1

  if [ -e "${TX_MARKER}" ]; then
    fail "Incomplete previous prompts-update transaction detected (${TX_MARKER}). Inspect git status, reconcile src/resources manually, and remove ${TX_MARKER} before retrying."
  fi

  ensure_no_unrelated_staged_changes

  local prompts_version
  prompts_version="$(read_version_file "${REPO_ROOT}/${PROMPTS_VERSION_REL}")"

  mkdir -p "${TARGET_ROOT}"

  WORK_DIR="$(mktemp -d "${TMPDIR:-/tmp}/prompts-update.XXXXXX")" \
    || fail "Unable to create the temporary working directory."
  local repository="${WORK_DIR}/PI-Prompts"
  STAGING_ROOT="${WORK_DIR}/staging"
  BACKUP_ROOT="${WORK_DIR}/backup"
  mkdir -p "${STAGING_ROOT}" "${BACKUP_ROOT}"

  local upstream_url
  upstream_url="$(clone_upstream "${repository}")"
  log "Upstream repository: ${upstream_url}"

  local release_tag
  release_tag="$(resolve_stable_release_tag "${repository}")"
  local release_ref="refs/tags/${release_tag}"
  local release_version="${release_tag}"

  git -C "${repository}" checkout --quiet --detach "${release_ref}" \
    || fail "Unable to check out ${release_ref}."

  log "Latest PI-Prompts release : ${release_version}"
  log "Stored version (${PROMPTS_VERSION_REL}): ${prompts_version}"

  local cmp_result=""
  cmp_result="$(compare_semver_versions "${prompts_version}" "${release_version}")" \
    || fail "Unable to compare stored version (${prompts_version}) with resolved release (${release_version})."

  if [ "${cmp_result}" != "upgrade" ]; then
    warn_if_local_drift "${repository}"
    log "Resolved version ${release_version} is not newer than the stored version ${prompts_version}; no synchronization performed."
    return 0
  fi

  verify_manifest_matches_tag "${repository}" "${release_tag}"

  [ -f "${VERIFY_CONTRACT_SCRIPT}" ] \
    || fail "Contract verification script not found: ${VERIFY_CONTRACT_SCRIPT}"

  local verify_output=""
  if ! verify_output="$(node "${VERIFY_CONTRACT_SCRIPT}" --source "${repository}" --json 2>&1)"; then
    fail "Offline contract verification failed for ${release_tag}: ${verify_output}"
  fi
  log "Verified upstream contract manifest for ${release_tag}."

  log "Synchronizing from ref: ${release_ref}"

  # Stage all 3 directories + contract manifest + version marker OUTSIDE src/resources/
  local spec source_rel target_rel copied_counts=()
  for spec in "${SYNC_SPECS[@]}"; do
    source_rel="${spec%%:*}"
    target_rel="${spec#*:}"
    local count
    count="$(stage_directory "${repository}/${source_rel}" "${STAGING_ROOT}/${target_rel}")"
    copied_counts+=("${target_rel}:${count}")
  done
  mkdir -p "$(dirname "${STAGING_ROOT}/${PROMPTS_CONTRACT_REL}")"
  cp -p "${repository}/pi-prompts-contract.json" "${STAGING_ROOT}/${PROMPTS_CONTRACT_REL}"
  printf '%s\n' "${release_version}" > "${STAGING_ROOT}/${PROMPTS_VERSION_REL}"

  # Begin atomic transaction: record marker, move current targets to backup, install staged copies
  printf 'started=%s\nfrom=%s\nto=%s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "${prompts_version}" "${release_version}" > "${TX_MARKER}"
  TX_ACTIVE=1

  local target_abs backup_dir
  for spec in "${SYNC_SPECS[@]}"; do
    target_rel="${spec#*:}"
    target_abs="${REPO_ROOT}/${target_rel}"
    backup_dir="${BACKUP_ROOT}/${target_rel}"
    mkdir -p "$(dirname "${backup_dir}")"
    if [ -d "${target_abs}" ]; then
      mv "${target_abs}" "${backup_dir}"
    else
      : > "${BACKUP_ROOT}/${target_rel}.absent"
    fi
    mkdir -p "$(dirname "${target_abs}")"
    mv "${STAGING_ROOT}/${target_rel}" "${target_abs}"
  done

  local file_rel file_abs backup_file
  for file_rel in "${PROMPTS_CONTRACT_REL}" "${PROMPTS_VERSION_REL}"; do
    file_abs="${REPO_ROOT}/${file_rel}"
    backup_file="${BACKUP_ROOT}/${file_rel}"
    mkdir -p "$(dirname "${backup_file}")"
    if [ -f "${file_abs}" ]; then
      mv "${file_abs}" "${backup_file}"
    else
      : > "${BACKUP_ROOT}/${file_rel}.absent"
    fi
    mkdir -p "$(dirname "${file_abs}")"
    mv "${STAGING_ROOT}/${file_rel}" "${file_abs}"
  done

  local item
  for item in "${copied_counts[@]}"; do
    log "Synchronized ${item#*:} file(s) into ${item%%:*}"
  done

  commit_update "${prompts_version}" "${release_version}"

  # Single verified commit succeeded: disarm rollback and clear transaction marker before cleanup deletes backups
  TX_ACTIVE=0
  rm -f "${TX_MARKER}"

  log "Bundled prompt resources updated to ${release_version}."
}

trap cleanup EXIT
main "$@"
