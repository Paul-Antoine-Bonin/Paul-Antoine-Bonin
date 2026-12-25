"""Render the runner: python3 run.py WORKDIR THREE_DIR GLB CONTRIB_SVG "query" [parallel]"""
import http.server, json, os, re, shutil, subprocess, sys, tempfile, threading
work, three, glb, contrib, query = sys.argv[1:6]
par = int(sys.argv[6]) if len(sys.argv) > 6 else 1
here = os.path.dirname(os.path.abspath(__file__))
os.makedirs(work + "/frames", exist_ok=True)
for f in ("index.html", "motion.js", "render.js"):
    shutil.copy(os.path.join(here, f), work)
shutil.copy(glb, work + "/paul-funko.glb")
if not os.path.lexists(work + "/three"):
    os.symlink(three, work + "/three")
lv = {"#151B23": 0, "#0E3B2E": 1, "#17664D": 2, "#2A9A74": 3, "#3FB98F": 3, "#4FD1A1": 4}
cols = {}
for x, y, f in re.findall(r'<rect x="(\d+)" y="(\d+)" width="11" height="11" rx="2" fill="(#\w+)"', open(contrib).read()):
    if int(y) < 160:
        cols.setdefault(int(x), []).append(lv[f])
json.dump([sorted((v for v in cols[x] if v), reverse=True) for x in sorted(cols)][-53:], open(work + "/weeks.json", "w"))
left = [par]


class H(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a):
        super().__init__(*a, directory=work)

    def do_POST(self):
        b = self.rfile.read(int(self.headers.get("Content-Length", 0)))
        if self.path.startswith("/save/"):
            open(work + "/frames/" + os.path.basename(self.path), "wb").write(b)
        else:
            m = b.decode()
            print(m, flush=True)
            if m == "done" or m.startswith("ERR"):
                left[0] -= 1
                if left[0] <= 0 or m.startswith("ERR"):
                    threading.Thread(target=srv.shutdown).start()
        self.send_response(200)
        self.end_headers()

    def log_message(self, *a):
        pass


srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), H)
url = "http://127.0.0.1:%d/index.html?%s" % (srv.server_port, query)
procs = [subprocess.Popen(["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "--headless=new",
                           "--user-data-dir=" + tempfile.mkdtemp(), "--remote-debugging-port=0",
                           "%s&part=%d&of=%d&tag=%d" % (url, i, par, i)], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
         for i in range(par)]
stop = threading.Timer(float(os.environ.get("LIMIT", "100")), srv.shutdown)
stop.start()
srv.serve_forever()
stop.cancel()
for p in procs:
    p.terminate()
