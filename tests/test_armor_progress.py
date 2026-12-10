"""Check that progress coverage is honest and reflects actual pack bindings."""
import sys
from collections import Counter
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT/'tools'))
from audit_armor_progress import inventory,markdown,REPORT
from build_unique_armor_art import PARTS

def test_progress_covers_every_wearable_and_reports_unfinished_work():
 rows=inventory();states=Counter(s for _,_,s in rows)
 assert len(rows)==106 and len({n for n,_,_ in rows})==106
 assert states['原画・モデル接続済み']==len(PARTS)
 assert states['未対応']==106-len(PARTS) and not states['接続要確認']
 assert REPORT.read_text(encoding='utf8')==markdown(rows)
 assert 'Bedrock実機' in markdown(rows) and '未検証' in markdown(rows)
