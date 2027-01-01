// クラウドの会話で、返答の決まりを AI に渡し、送る前の返答を検査する。Mac の会話では、何もしない
// .claude/settings.json の hook(SessionStart、PreToolUse、Stop)から動く。見るのは、字数、表、英語だけの行
// 動かないときと、続けて 3 回止めたあとは、止めずに出す
const fs = require("fs"), os = require("os"), path = require("path");
const MAX = 200, LIMIT = 3;
const RULE = `# ユーザーへの返答の決まり(クラウドの会話)

返答は、送る前に検査される。最初から次のとおりに書く。

- 本文は ${MAX} 字までとし、結論から敬語で書く。表は使わない(携帯で見えないため)。
- 収まらない内容は、ページかファイルにまとめ、要点とリンクを書く。
- 時間のかかる依頼では、確かめて分かった答えを先に送り、残りを続ける。
- 事実の文は、道具の出力で確かめたものだけを書く。確かめていないことは、「確かめていない」と書く。
- ファイルの変更、コミット、push、公開をしたときと、決めてもらうことがあるときは、本文に書く。
- リポジトリの CLAUDE.md に返答の手順があれば、それにも従う。`;
const noCode = (t) => t.replace(/```[\s\S]*?```/g, "");
const count = (t) => t.replace(/\[([^\]\n]*)\]\([^)\s]*\)/g, "$1").replace(/https?:\/\/\S+/g, "")
  .replace(/^\s*(?:[-*>]|#{1,6}|\d+\.)\s+/gm, "").replace(/\*\*|`|\s/g, "").length;
function reasons(t) {
  const out = [], n = count(t);
  if (n > MAX) out.push(`本文が ${n} 字ある。${MAX} 字までにする。収まらない内容は、ページかファイルに移す`);
  if (/^\s*\|?[ :|-]*-{3,}[ :|-]*\|[ :|-]*$/m.test(noCode(t))) out.push("表がある。項目ごとの短い行にする");
  const plain = (l) => l.replace(/\[[^\]]*\]\([^)]*\)|https?:\/\/\S+|`[^`]*`/g, "");
  const en = noCode(t).split("\n").filter((l) => !/[ぁ-んァ-ヶ一-龠]/.test(l) && /[A-Za-z]{2,}( +[A-Za-z]{2,}){3,}/.test(plain(l)));
  if (en.length) out.push(`英語だけの行がある。日本語で書く: ${en[0].slice(0, 60)}`);
  return out;
}
function main() {
  // 環境のセットアップスクリプトが同じ検査を入れているときは、二重に動かさない
  if (process.env.CLAUDE_CODE_REMOTE !== "true" || fs.existsSync(path.join(os.homedir(), ".claude/reply-check/check.js"))) return;
  const input = JSON.parse(fs.readFileSync(0, "utf8")), stop = input.hook_event_name === "Stop";
  if (input.hook_event_name === "SessionStart") return console.log(RULE);
  // プロジェクトのスレッドの返答は、道具で送る。最後の文は、ユーザーに届かない
  const sent = () => { try { return fs.readFileSync(input.transcript_path, "utf8").includes('"name":"mcp__hearthbot__'); } catch { return false; } };
  const text = stop ? (sent() ? "" : input.last_assistant_message) : (input.tool_input || {}).text;
  // 日本語の返答だけを見る
  if (typeof text !== "string" || !/[ぁ-んァ-ヶ]/.test(text)) return;
  const file = path.join(os.tmpdir(), `reply-check-${String(input.session_id).replace(/[^\w-]/g, "")}`);
  const why = reasons(text);
  let n = 0;
  try { n = Number(fs.readFileSync(file, "utf8")) || 0; } catch {}
  const block = why.length > 0 && n < LIMIT;
  fs.writeFileSync(file, String(block ? n + 1 : 0));
  if (!block) return;
  const say = `返答の検査で止めた。理由の所だけを直して、もう一度送る。\n${why.map((w) => `- ${w}`).join("\n")}`;
  console.log(JSON.stringify(stop ? { decision: "block", reason: say }
    : { hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision: "deny", permissionDecisionReason: say } }));
}
try { main(); } catch (e) { console.error(`返答の検査が動かない: ${e.message}`); }
