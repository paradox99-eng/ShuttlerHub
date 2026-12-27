"""Smoke-test the actual published libraries without a live project or login."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import os, re, threading
from playwright.sync_api import sync_playwright

html = Path("dist/index.html").read_text()
def asset(name):
    return re.search(r'src="(/assets/[a-f0-9]+/' + re.escape(name) + ')"', html)[1]

root = asset('app.js').removesuffix('app.js')
server = ThreadingHTTPServer(("127.0.0.1", 0), partial(SimpleHTTPRequestHandler, directory="dist"))
threading.Thread(target=server.serve_forever, daemon=True).start()
base = f"http://127.0.0.1:{server.server_port}"
with sync_playwright() as w:
    browser = w.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"))
    page = browser.new_page(service_workers="block")
    page.route("**/*", lambda route: route.continue_() if route.request.url.startswith(base + "/") else route.abort())
    page.goto(base + "/offline.html")
    page.add_script_tag(url=base + asset('supabase.js'))
    assert page.evaluate("""() => {
      const client = window.supabase.createClient(location.origin, 'local-fixture', {
        auth:{persistSession:false, autoRefreshToken:false, detectSessionInUrl:false}
      });
      return [client.rpc,client.auth.signInWithOtp,client.auth.verifyOtp,client.auth.signOut,
        client.auth.mfa.challenge,client.auth.mfa.verify,client.auth.mfa.getAuthenticatorAssuranceLevel]
        .every(fn => typeof fn === 'function');
    }""")
    assert page.evaluate("""async root => {
      const three = await import(root + 'three.module.js');
      await import(root + 'arena.js');
      return !!three.WebGLRenderer && !!three.MeshPhysicalMaterial;
    }""", root)
    browser.close()
server.shutdown()
print("Published libraries loaded offline")
