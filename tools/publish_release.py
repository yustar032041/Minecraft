#!/usr/bin/env python3
"""8界風記のリリースを GitHub に公開する（1つのリリースに全版を添付する）。

    python tools/publish_release.py --dry-run          # 本文を表示するだけ
    python tools/publish_release.py                    # 全版を組み立てて v<release> を公開
    python tools/publish_release.py --replace          # 同じ版番号のリリースを作り直す（上げ直し）
    python tools/publish_release.py --skip-build       # build/editions/ の .mcaddon をそのまま使う
    python tools/publish_release.py --delete-others    # ほかのリリースとタグをすべて削除する

版番号は addons/hakkai/editions.json の release と manifest の version で決まる。
不具合修正で上げ直すときは、manifest と editions.json の版番号を上げて公開するか、
同じ版番号のまま --replace で添付ファイルを差し替える。
タグはいま push 済みのコミット（HEAD）に付ける。push していないと失敗する。
"""
import argparse
import json
import pathlib
import re
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tools'))
import build_editions  # noqa: E402

NOTES_DIR = ROOT / 'docs/hakkai/release_notes'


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
             'Minecraft 統合版（Bedrock）のアドオンです。**下のどれか1つだけ**をダウンロードしてください。',
             '単体版は、それ1つを入れるだけで遊べます。いくつかの機能を一緒に遊びたいときは完成版を入れてください。',
             '単体版どうし・単体版と完成版を同じワールドに重ねて入れないでください。', '',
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
    notes = NOTES_DIR / f"RELEASE_NOTES_v{config['release']}.md"
    if notes.exists():
        lines += ['', notes.read_text(encoding='utf-8').strip()]
    lines += ['', '---',
              '入れ方：ダウンロードした .mcaddon を開くと Minecraft に取り込まれます。ワールドの設定で、'
              'ビヘイビアパックとリソースパックの両方を有効にしてください。最低エンジンは 1.26.60 です。',
              '大切なワールドはバックアップしてから入れてください。Bedrock 実機での動作は保証できません。']
    return '\n'.join(lines) + '\n'


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--dry-run', action='store_true', help='公開せず本文だけ表示する')
    parser.add_argument('--skip-build', action='store_true', help='組み立てずに build/editions/ の .mcaddon を使う')
    parser.add_argument('--replace', action='store_true', help='同じタグのリリースがあれば削除して作り直す')
    parser.add_argument('--delete-others', action='store_true', help='このリリース以外のリリースとタグを削除する')
    args = parser.parse_args()

    config = build_editions.load_config()
    tag = f"v{config['release']}"
    if not args.skip_build:
        build_editions.build_all()
    archives = {}
    for edition_id in config['editions']:
        edition = build_editions.Edition(config, edition_id)
        path = build_editions.OUT_ROOT / edition.archive_name()
        if not path.exists():
            raise SystemExit(f'missing archive: {path}（--skip-build を外して組み立ててください）')
        archives[edition_id] = path
    slug = repo_slug()
    body = release_body(config, slug, archives)
    if args.dry_run:
        print(body)
        return

    head = git('rev-parse', 'HEAD')
    branch = git('rev-parse', '--abbrev-ref', 'HEAD')
    remote = git('ls-remote', 'origin', f'refs/heads/{branch}').split()
    if not remote or remote[0] != head:
        raise SystemExit(f'HEAD {head[:8]} is not pushed to origin/{branch}; push first')

    exists = gh('release', 'view', tag, check=False).returncode == 0
    if exists and not args.replace:
        raise SystemExit(f'{tag} already exists; use --replace to rebuild it')
    if exists:
        gh('release', 'delete', tag, '--yes', '--cleanup-tag')
    body_file = build_editions.OUT_ROOT / f'release_body_{tag}.md'
    body_file.write_text(body, encoding='utf-8')
    gh('release', 'create', tag, *map(str, archives.values()), '--target', head,
       '--title', f'8界風記 {tag}（完成版＋単体版3種）', '--notes-file', str(body_file), '--latest', capture=False)
    print(f'published {tag}: https://github.com/{slug}/releases/tag/{tag}')

    if args.delete_others:
        listed = json.loads(gh('release', 'list', '--limit', '200', '--json', 'tagName').stdout)
        for item in listed:
            if item['tagName'] != tag:
                gh('release', 'delete', item['tagName'], '--yes', '--cleanup-tag')
                print('deleted release', item['tagName'])
        for ref in git('ls-remote', '--tags', 'origin').splitlines():
            name = ref.split('refs/tags/')[-1].removesuffix('^{}')
            if name != tag and gh('api', '-X', 'DELETE', f'repos/{slug}/git/refs/tags/{name}', check=False).returncode == 0:
                print('deleted tag', name)


if __name__ == '__main__':
    main()
