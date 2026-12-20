#!/usr/bin/env python3
"""8界風記のリリースを GitHub に公開する（1つのリリースに全版を添付する）。

    python tools/publish_release.py --dry-run          # 本文を表示するだけ
    python tools/publish_release.py                    # タグ v<release> を HEAD に付けて push する
    python tools/publish_release.py --replace          # 同じ版番号のリリースとタグを消して作り直す（上げ直し）
    python tools/publish_release.py --delete-others    # ほかのリリースとタグをすべて削除する

タグを push すると、GitHub Actions（.github/workflows/release.yml）が全版を組み立て、
起動テストを通してから、リリースを作って .mcaddon を添付する（--ci モード）。
版番号は addons/hakkai/editions.json の release と manifest の version で決まる。
不具合修正で上げ直すときは、版番号を上げて公開するか、同じ版番号のまま --replace を付ける。
"""
import argparse
import json
import os
import pathlib
import re
import shutil
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tools'))
import build_editions  # noqa: E402

NOTES_DIR = ROOT / 'docs/hakkai/release_notes'

# 切り分け用の参照版: 実機で動いていた v2.2.3 の実物を当時のツールで再現して
# 同じリリースに添付する（v2.2.3 以降の要素が入らないときの足がかり）。
# GitHub はハッシュ直指定の fetch を許さないので、歴史に付けた tag から取る。
REFERENCE_TAG = 'v2.2.3'
REFERENCE_ARCHIVE = 'Hakkai-Complete-v2.2.3.mcaddon'


def build_reference_archive():
    """v2.2.3 のタグを worktree で取り出し、当時の build_editions.py で再現する。"""
    out_root = build_editions.OUT_ROOT
    out = out_root / REFERENCE_ARCHIVE
    if out.exists():
        return out
    work = pathlib.Path('/tmp/v223_reference')
    subprocess.run(['git', 'fetch', '--depth', '1', 'origin', f'refs/tags/{REFERENCE_TAG}:refs/tags/{REFERENCE_TAG}'],
                   cwd=ROOT, check=True, capture_output=True)
    subprocess.run(['git', 'worktree', 'add', str(work), REFERENCE_TAG],
                   cwd=ROOT, check=True, capture_output=True)
    subprocess.run([sys.executable, 'tools/build_editions.py', '--edition', 'full'],
                   cwd=work, check=True)
    src = work / 'build/editions' / REFERENCE_ARCHIVE
    if not src.exists():
        raise SystemExit(f'reference build missing: {src}')
    out_root.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(src, out)
    return out


def gh(*args, check=True, capture=True):
    return subprocess.run(['gh', *args], cwd=ROOT, check=check, text=True,
                          capture_output=capture)


def git(*args):
    return subprocess.run(['git', *args], cwd=ROOT, check=True, text=True, capture_output=True).stdout.strip()


def repo_slug():
    return gh('repo', 'view', '--json', 'nameWithOwner', '-q', '.nameWithOwner').stdout.strip()


def release_body(config, slug, archives):
    tag = f"v{config['release']}"
    lines = [f"# 8界風記 v{config['release']}", '',
             'Minecraft 統合版（Bedrock）のアドオンです。**下の完成版を 1 つだけ**ダウンロードしてください。',
             '', '',
             '| 版 | 入っている機能 | ダウンロード | 容量 |', '|---|---|---|---|']
    for edition_id, spec in config['editions'].items():
        path = archives[edition_id]
        size = path.stat().st_size / 1024 / 1024
        url = f'https://github.com/{slug}/releases/download/{tag}/{path.name}'
        features = '・'.join(re.sub(r'（[^）]*）', '', config['features'][f]).replace('、', '・') for f in spec['features'])
        lines.append(f"| **{spec['short']}** | {features} | [{path.name}]({url}) | {size:.0f} MB |")
    lines += ['']
    for spec in config['editions'].values():
        lines.append(f"- **{spec['name']}**：{spec['description']}")
    ref_url = f'https://github.com/{slug}/releases/download/{tag}/{REFERENCE_ARCHIVE}'
    lines += ['', f'（切り分け用の参照版：実機で動いていた v2.2.3 の当時の実物 [{REFERENCE_ARCHIVE}]({ref_url}) も同じリリースに添付しています。完成版は上の表の物を 1 つだけ入れてください。）']
    notes = NOTES_DIR / f"RELEASE_NOTES_v{config['release']}.md"
    if notes.exists():
        lines += ['', notes.read_text(encoding='utf-8').strip()]
    lines += ['', '---',
              '入れ方：ダウンロードした .mcaddon を開くと Minecraft に取り込まれます。ワールドの設定で、'
              'ビヘイビアパックとリソースパックの両方を有効にしてください。最低エンジンは 1.26.60 です。',
              '大切なワールドはバックアップしてから入れてください。Bedrock 実機での動作は保証できません。']
    return '\n'.join(lines) + '\n'


def collect_archives(config):
    archives = {}
    for edition_id in config['editions']:
        path = build_editions.OUT_ROOT / build_editions.Edition(config, edition_id).archive_name()
        if not path.exists():
            raise SystemExit(f'missing archive: {path}')
        archives[edition_id] = path
    return archives


def publish_from_ci(config, tag):
    """Run inside GitHub Actions for a pushed tag: build, test, attach."""
    if os.environ.get('GITHUB_REF') != f'refs/tags/{tag}':
        raise SystemExit(f"tag {os.environ.get('GITHUB_REF')} does not match editions.json release {tag}")
    build_editions.build_all()
    archives = collect_archives(config)
    # 参照版は切り分け用のおまけ。ここで失敗しても本体のリリースは必ず出す。
    uploads = list(map(str, archives.values()))
    try:
        uploads.append(str(build_reference_archive()))
    except Exception as exc:
        print(f'reference build failed ({exc}); publishing without it')
    slug = os.environ['GITHUB_REPOSITORY']
    body_file = build_editions.OUT_ROOT / f'release_body_{tag}.md'
    body_file.write_text(release_body(config, slug, archives), encoding='utf-8')
    title = f'8界風記 {tag}（完成版）'
    if gh('release', 'view', tag, check=False).returncode == 0:
        gh('release', 'upload', tag, *uploads, '--clobber', capture=False)
        gh('release', 'edit', tag, '--title', title, '--notes-file', str(body_file), '--latest', capture=False)
    else:
        gh('release', 'create', tag, *uploads, '--verify-tag',
           '--title', title, '--notes-file', str(body_file), '--latest', capture=False)
    print(f'published {tag}: https://github.com/{slug}/releases/tag/{tag}')


HAKKAI_TAG = re.compile(r'^v\d+\.\d+\.\d+$')


def delete_others(slug, tag):
    # One "<id> <tag>" line per release; works with old gh versions too.
    out = gh('api', '--paginate', f'repos/{slug}/releases?per_page=100',
             '--jq', '.[] | "\\(.id) \\(.tag_name)"').stdout
    for item in ({'id': ln.split(' ', 1)[0], 'tag_name': ln.split(' ', 1)[1]} for ln in out.splitlines() if ln.strip()):
        # 八界風記のリリース（v7.2.6 など）だけを消す。天蓋戦争（tengai-v...）などほかのアドオンは残す
        if item['tag_name'] != tag and HAKKAI_TAG.match(item['tag_name']):
            gh('api', '-X', 'DELETE', f"repos/{slug}/releases/{item['id']}")
            print('deleted release', item['tag_name'])
    for ref in git('ls-remote', '--tags', 'origin').splitlines():
        name = ref.split('refs/tags/')[-1].removesuffix('^{}')
        if name != tag and HAKKAI_TAG.match(name) and gh('api', '-X', 'DELETE', f'repos/{slug}/git/refs/tags/{name}', check=False).returncode == 0:
            print('deleted tag', name)


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--dry-run', action='store_true', help='公開せず本文だけ表示する（build/editions/ の .mcaddon を使う）')
    parser.add_argument('--replace', action='store_true', help='同じタグのリリースとタグを消してから作り直す')
    parser.add_argument('--delete-others', action='store_true', help='このリリース以外のリリースとタグを削除する')
    parser.add_argument('--ci', action='store_true', help='GitHub Actions 用：組み立てて添付する')
    args = parser.parse_args()

    config = build_editions.load_config()
    tag = f"v{config['release']}"
    if args.ci:
        return publish_from_ci(config, tag)
    slug = repo_slug()
    if args.dry_run:
        print(release_body(config, slug, collect_archives(config)))
        return
    if args.delete_others and not (args.replace or gh('release', 'view', tag, check=False).returncode):
        # Only cleaning up: the current release already exists.
        return delete_others(slug, tag)

    head = git('rev-parse', 'HEAD')
    branch = git('rev-parse', '--abbrev-ref', 'HEAD')
    remote = git('ls-remote', 'origin', f'refs/heads/{branch}').split()
    if not remote or remote[0] != head:
        raise SystemExit(f'HEAD {head[:8]} is not pushed to origin/{branch}; push first')
    remote_tag = git('ls-remote', 'origin', f'refs/tags/{tag}')
    if remote_tag and not args.replace:
        raise SystemExit(f'{tag} already exists; use --replace to rebuild it')
    if remote_tag:
        gh('release', 'delete', tag, '--yes', check=False)
        gh('api', '-X', 'DELETE', f'repos/{slug}/git/refs/tags/{tag}', check=False)
    subprocess.run(['git', 'tag', '-f', tag, head], cwd=ROOT, check=True, capture_output=True)
    subprocess.run(['git', 'push', 'origin', f'refs/tags/{tag}'], cwd=ROOT, check=True)
    print(f'pushed {tag} at {head[:8]}; GitHub Actions builds and attaches the editions:')
    print(f'  https://github.com/{slug}/actions/workflows/release.yml')
    if args.delete_others:
        delete_others(slug, tag)


if __name__ == '__main__':
    main()
