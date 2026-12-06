import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
from panel import Registry, validate

class PanelTest(unittest.TestCase):
    def test_validation(self):
        for name in ("../bad","-bad","x;id","a\nb"):
            with self.assertRaises(ValueError):
                validate(name,"123","12345:"+"a"*30,"-1001","on")
    def test_isolation(self):
        with tempfile.TemporaryDirectory() as d:
            r=Registry(d)
            r.add("alice","123","12345:"+"a"*30,"-1001","on")
            r.add("bob","456","12346:"+"b"*30,"-1002","off")
            self.assertNotEqual(r.read("alice")["MAX_SESSION_KEY"],r.read("bob")["MAX_SESSION_KEY"])
            self.assertEqual(r.path("alice").stat().st_mode & 0o777,0o600)
            with self.assertRaises(ValueError):
                r.add("charlie","789","12345:"+"a"*30,"-1003","on")
            with patch("panel.subprocess.run") as run:
                r.command("alice","start")
                args=run.call_args.args[0]
                self.assertIn("telemax-alice",args)
                self.assertIn(str(r.path("alice")),args)
                self.assertNotIn(str(r.path("bob")),args)
                self.assertNotIn("shell",run.call_args.kwargs)
    def test_symlink(self):
        with tempfile.TemporaryDirectory() as d:
            r=Registry(d)
            r.path("alice").symlink_to("/etc/passwd")
            with self.assertRaises(OSError):
                r.read("alice")
