"""Local camera-capable preview; standard Python, no packages required."""
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
import os
import sys
import threading
import webbrowser
os.chdir(Path(__file__).resolve().parent / 'dist')
class PreviewHandler(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()

try:
    server = ThreadingHTTPServer(('127.0.0.1', 4173), PreviewHandler)
except OSError as error:
    print(f'서버를 열지 못했습니다: {error}', file=sys.stderr)
    print('4173 포트를 사용 중인 이전 서버를 Ctrl+C로 종료한 뒤 다시 실행해주세요.', file=sys.stderr)
    sys.exit(1)
url = 'http://localhost:4173'
print(f'살아 있는 언어 — 손으로 참여: {url}', flush=True)
print('종료: Ctrl+C · 카메라는 화면에서 직접 켜야 합니다.', flush=True)
if '--open' in sys.argv:
    threading.Timer(.6, lambda: webbrowser.open(url)).start()
try:
    server.serve_forever()
except KeyboardInterrupt:
    print('\n서버를 종료했습니다.')
finally:
    server.server_close()
