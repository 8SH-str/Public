import hmac
import json
import tempfile
import threading
import unittest
from http.client import HTTPConnection
from pathlib import Path

from app import serve
from engine import Engine


def event(**changes):
    return dict({"post_type": "message", "message_type": "group", "group_id": 10,
                 "user_id": 1, "self_id": 9, "message_id": 100, "message": "/help"}, **changes)


class Commands(unittest.TestCase):
    def test_poll_summary(self):
        run = self.bot.run
        for ballots, expected in [("", "无人投票"), ("12", "并列最高票：A、B"), ("121", "最高票：A")]:
            run("/poll 新建 Lunch|A|B|C", "owner", "g")
            for user, vote in enumerate(ballots):
                run("/poll " + vote, str(user), "g")
            self.assertIn(expected, run("/poll 结束", "owner", "g").splitlines())

    def test_my_vote_tracks_changes_and_withdrawal(self):
        run = self.bot.run
        run("/poll 新建 午餐|面|饭", "a", "g")
        run("/poll 1", "a", "g")
        self.assertEqual(run("/poll 我的", "a", "g"), "你的选择：1. 面")
        self.assertEqual(run("/poll mine", "b", "g"), "你还没有投票。")
        run("/poll 2", "a", "g")
        self.assertEqual(run("/poll MINE", "a", "g"), "你的选择：2. 饭")
        run("/poll 撤票", "a", "g")
        self.assertEqual(run("/poll 我的", "a", "g"), "你还没有投票。")

    def test_poll_shares_follow_current_ballots(self):
        run = self.bot.run
        self.assertNotIn("%", run("/poll 新建 lunch|A|B", "a", "g"))
        run("/poll 1", "a", "g")
        run("/poll 1", "b", "g")
        self.assertIn("A · 2 票（66.7%）", run("/poll 2", "c", "g"))
        self.assertIn("B · 2 票（66.7%）", run("/poll 2", "b", "g"))
        self.assertIn("A · 1 票（50.0%）", run("/poll undo", "c", "g"))
        self.assertIn("B · 1 票（50.0%）", run("/poll 结束", "a", "g"))

    def test_undo_only_own_vote(self):
        run = self.bot.run
        run("/poll 新建 lunch|A|B", "a", "g")
        for voter in ("a", "b"):
            run("/poll 1", voter, "g")
        self.assertIn("A · 1 票", run("/poll 撤票", "b", "g"))
        self.assertIn("还没有投票", run("/poll undo", "b", "g"))
        self.assertIn("A · 0 票", run("/poll UNDO", "a", "g"))

    def test_multiword_pick(self):
        run = self.bot.run
        for sep in ("|", "｜"):
            self.assertIn(run("/pick New York " + sep + " Hong Kong", "a", "g"),
                          ["就选「New York」吧！", "就选「Hong Kong」吧！"])
        self.assertIn("不能为空", run("/pick A||B", "a", "g"))
        self.assertIn(run("/pick A B", "a", "g"), ["就选「A」吧！", "就选「B」吧！"])

    def setUp(self):
        self.bot = Engine()
        self.addCleanup(self.bot.db.close)

    def test_full_width_poll_input(self):
        run = self.bot.run
        self.assertIn("2–8", run("/poll 新建　午饭｜面｜面", "a", "g"))
        self.assertIn("2–8", run("/poll 新建　午饭｜面||饭", "a", "g"))
        run("/poll 新建　午饭｜面|饭", "a", "g")
        self.assertIn("饭 · 1 票", run("/poll ２", "b", "g"))
        self.assertIn("请输入", run("/poll ３", "b", "g"))
        self.assertIn("饭 · 1 票", run("/poll", "a", "g"))

    def test_participation_counts_people_after_changes(self):
        run = self.bot.run
        for cmd, user, count in [("新建 A|B|C", "a", 0), ("1", "a", 1), ("２", "a", 1),
                                 ("1", "b", 2), ("撤票", "a", 1), ("结束", "a", 1)]:
            self.assertIn(f"参与人数：{count} 人", run("/poll " + cmd, user, "g"))

    def test_poll(self):
        run = self.bot.run
        run("/poll 新建 今天 | 饭 | 面", "a", "group")
        run("/poll 1", "b", "group")
        result = run("/poll 2", "b", "group")
        self.assertIn("饭 · 0 票", result)
        self.assertIn("面 · 1 票", result)
        self.assertIn("只有发起人", run("/poll 结束", "b", "group"))
        self.assertIn("没有投票", run("/poll", "a", "other"))
        self.assertIn("已结束", run("/poll 结束", "a", "group"))
        self.assertIn("没有投票", run("/poll", "a", "group"))

    def test_persistent_toggle(self):
        with tempfile.TemporaryDirectory() as temp:
            path = Path(temp) / "test.sqlite"
            bot = Engine(path)
            bot.toggle("pick", False)
            bot.db.close()
            bot = Engine(path)
            try:
                self.assertNotIn("/pick", bot.run("/help", "a", "room"))
                self.assertIsNone(bot.run("/pick A B", "a", "room"))
            finally:
                bot.db.close()

    def test_segments(self):
        msg = [{"type": "text", "data": {"text": "/help"}}]
        self.assertIn("/poll", self.bot.event(event(message=msg))["reply"])
        self.assertEqual({}, self.bot.event(event(message_id=2, message=msg+[{"type":"image"}])))

    def test_ignore(self):
        for e in [event(user_id=9), event(message="hi"), event(post_type="notice"), {}]:
            self.assertEqual({}, self.bot.event(e))

    def test_duplicate(self):
        self.assertTrue(self.bot.event(event()))
        self.assertFalse(self.bot.event(event()))
        self.assertTrue(self.bot.event(event(group_id=11)))

    def test_rollback(self):
        def broken(ctx, args):
            ctx.state["bad"] = True
            raise RuntimeError()
        self.bot.plugins["help"].handle = broken
        self.assertIn("失败", self.bot.event(event())["reply"])
        self.assertIsNone(self.bot.db.execute("SELECT * FROM seen").fetchone())
        self.assertIsNone(self.bot.db.execute("SELECT * FROM storage").fetchone())


class HTTP(unittest.TestCase):
    def setUp(self):
        self.server = serve(0, ":memory:", "test-only")
        threading.Thread(target=self.server.serve_forever, daemon=True).start()
        self.addCleanup(self.server.live.db.close)
        self.addCleanup(self.server.demo.db.close)
        self.addCleanup(self.server.server_close)
        self.addCleanup(self.server.shutdown)

    def post(self, path, data, headers):
        conn = HTTPConnection(self.server.address, timeout=3)
        conn.request("POST", path, data, headers)
        r = conn.getresponse()
        result = r.status, json.loads(r.read())
        conn.close()
        return result

    def test_signed(self):
        data = json.dumps(event(message_type="private")).encode()
        self.assertEqual(403, self.post("/onebot", data, {})[0])
        headers = {"X-Signature":"sha1="+hmac.digest(self.server.secret,data,"sha1").hex()}
        self.assertEqual(403, self.post("/onebot", data+b" ", headers)[0])
        self.assertTrue(self.post("/onebot", data, headers)[1]["auto_escape"])
        self.server.secret = b""
        self.assertEqual(403, self.post("/onebot", data, headers)[0])

    def test_admin(self):
        headers = {"Origin":"http://"+self.server.address}
        self.assertEqual(403, self.post("/status", b"{}", headers)[0])
        headers["Authorization"] = "Bearer "+self.server.token
        data = json.dumps({"text":"/poll 新建 Test | A | B","user":"A"})
        self.assertIn("Test", self.post("/try", data, headers)[1]["reply"])
        self.assertIn("没有投票", self.server.live.run("/poll","A","demo"))
        headers["Origin"] = "https://example.org"
        self.assertEqual(403, self.post("/status", b"{}", headers)[0])
