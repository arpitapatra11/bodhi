import Books from "./Books";
import ChatBook from "./ChatBook";
import PickBook from "./PickBook";
import { clearBooks, listBooks, saveBook, type Book } from "./bookStore";
import Listen from "./Listen";
import Pictures from "./Pictures";
import { useEffect, useReducer, useRef, useState } from "react";
import * as api from "./api";
import { fit, useCloud } from "./cloud";
import { Saved } from "./saved";
import { applySettings, loadSettings, saveSettings, type A11ySettings } from "./a11y";
import { chatTitle, isQuestion, reflow } from "./text";
import OpenChat, { type Talked } from "./OpenChat";
import LangMenu from "./LangMenu";
import Notes from "./Notes";
import CopyButton from "./CopyButton";
import TextParts from "./TextParts";
import Reader from "./Reader";
import Revise from "./Revise";
import { clearWords } from "./reviseStore";
import type { Reply } from "./Sentences";
import { verdictCopy } from "./copy";
import { strings, type Lang } from "./i18n";
import { initialFlow, reduce, type Flow } from "./flow";
import type { EventType, Stage } from "./types";

// a chat is either a checked passage (flow) or something typed or attached (talk)
type Talk = Talked & { text: string; asked: boolean };
type Chat = { id: string; flow?: Flow; answers?: Partial<Record<Stage, string>>; talk?: Talk; book?: { id: string; name: string }; saved?: Record<string, unknown>; pinned: boolean };
const CHATS = "bodhi.chats"; // kept in this browser until sign out or delete
const PROFILE = "bodhi.profile"; // name and consent choice, so the welcome screens show only once
function profile(): { name: string; storeAnswers: boolean } | null {
  try { const p = JSON.parse(localStorage.getItem(PROFILE) ?? "null"); return typeof p?.name === "string" && p.name ? p : null; } catch { return null; }
}
const forgetProfile = () => { try { localStorage.removeItem(PROFILE); } catch { /* nothing stored */ } };
function savedChats(): Chat[] {
  try { const list = JSON.parse(localStorage.getItem(CHATS) ?? "[]"); return Array.isArray(list) ? list : []; } catch { return []; }
}
const OPEN = "bodhi.open"; // only the id of the chat on screen, so a signed-in student returns to it
const titleOf = (c: Chat) => c.book ? c.book.name : c.talk ? c.talk.text.slice(0, 40) : chatTitle(c.flow!.pair!.key_terms_en);
const KEY = "bodhi.session";
function sessionId(): string {
  try {
    const id = localStorage.getItem(KEY) ?? crypto.randomUUID();
    localStorage.setItem(KEY, id);
    return id;
  } catch { return crypto.randomUUID(); }
}

type Tab = "chat" | "notes" | "reader" | "revise" | "books";

export default function App() {
  const [flow, dispatch] = useReducer(reduce, initialFlow, (first): Flow => {
    const p = profile();
    return p ? { ...first, step: "start", storeAnswers: !!p.storeAnswers } : first;
  });
  const [session, setSession] = useState(sessionId);
  const [name, setName] = useState(() => profile()?.name ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [settings, setSettings] = useState(loadSettings);
  const [lang, setLang] = useState<Lang>("en");
  const [draft, setDraft] = useState("");
  const [answers, setAnswers] = useState<Partial<Record<Stage, string>>>({});
  const [sent, setSent] = useState<string[]>([]);
  const [chats, setChats] = useState(savedChats);
  useEffect(() => { try { localStorage.setItem(CHATS, JSON.stringify(fit(chats))); } catch { /* storage blocked or full */ } }, [chats]);
  const [side, setSide] = useState(() => window.innerWidth > 736);
  const [query, setQuery] = useState<string | null>(null);
  const [pending, setPending] = useState("");
  const [big, setBig] = useState(false);
  const [full, setFull] = useState(false);
  const [menu, setMenu] = useState(false);
  const [soon, setSoon] = useState(false);
  const [named, setNamed] = useState(() => !!profile());
  const [adult, setAdult] = useState(false);
  const [keep, setKeep] = useState(false);
  const [tool, setTool] = useState<Tab>("chat");
  const [tabs, setTabs] = useState<Tab[]>([]);
  const [pick, setPick] = useState("");
  const [question, setQuestion] = useState("");
  const [talkId, setTalkId] = useState("");
  const restored = useRef(false);
  const [reply, setReply] = useState<Reply | null>(null);
  const [noteText, setNoteText] = useState("");
  const [readText, setReadText] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);
  const [chatBook, setChatBook] = useState<Book>();
  const [picking, setPicking] = useState(false);
  const [shelf, setShelf] = useState(0); // bumped so an open Library tab reloads
  const [reading, setReading] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  const shownKey = useRef("");
  const t = strings[lang];
  const queue = useRef(Promise.resolve());
  const durations = useRef<Record<string, number>>({});
  const shownAt = useRef(0);

  const cloud = useCloud(chats, setChats, settings, (s) => change(s));
  const googleName = cloud.user?.user_metadata?.full_name?.split(" ")[0] ?? "";
  useEffect(() => { if (googleName) setName((n) => n || googleName); }, [googleName, session]);
  useEffect(() => {
    if (flow.step !== "consent" && name.trim()) try { localStorage.setItem(PROFILE, JSON.stringify({ name: name.trim(), storeAnswers: flow.storeAnswers })); } catch { /* storage blocked */ }
  }, [flow.step, flow.storeAnswers, name]);
  useEffect(() => applySettings(settings), [settings]);
  useEffect(() => { document.documentElement.lang = lang; }, [lang]);
  useEffect(() => { end.current?.scrollIntoView?.({ block: "end" }); }, [flow.step, busy, error]);
  const change = (s: A11ySettings) => { setSettings(s); saveSettings(s); };

  // events go one at a time so they arrive in order; a lost event never blocks the student
  const log = (type: EventType, payload: object, firstName = name) => {
    queue.current = queue.current
      .then(() => api.sendEvent({ sessionId: session, firstName, type, payload }))
      .catch(() => {});
  };
  const run = async (work: () => Promise<void>) => {
    setBusy(true); setError(""); setBig(false); setMenu(false);
    try { await work(); }
    catch (e) { setError(e instanceof api.ApiError && lang === "en" ? e.message : t.failed); }
    finally { setBusy(false); setPending(""); }
  };

  const start = (firstName: string, passage: string) => run(async () => {
    setPending(passage); setFull(false);
    setName(firstName);
    const pair = await api.createPair(session, passage);
    durations.current = {};
    dispatch({ type: "pair_ready", passage, pair, questionId: crypto.randomUUID() });
    setDraft(""); setAnswers({}); setSent([]);
  });

  const submit = (stage: Stage, answer: string) => run(async () => {
    const pair = flow.pair!;
    setPending(answer);
    // time the first submit only, so a failed request does not count model waiting
    const duration_ms = (durations.current[flow.questionId + stage] ??= Math.max(1, Math.round(performance.now() - shownAt.current)));
    const { correct } = await api.gradeAnswer(session, pair, stage === "hi" ? "hi" : "en", answer);
    const done = stage === "hi" || (stage === "en" && correct);
    const result = done
      ? await api.explain(session, flow.passage, pair, stage === "en", stage === "hi" ? correct : null)
      : undefined;
    log("answer", { question_id: flow.questionId, stage, correct, duration_ms, ...(flow.storeAnswers && { answer_text: answer }) });
    if (result) log("verdict", { question_id: flow.questionId, verdict: result.verdict });
    dispatch({ type: "graded", stage, correct, result });
    setAnswers((a) => ({ ...a, [stage]: answer })); setDraft("");
  });

  const remove = () => run(async () => {
    await queue.current;
    await api.deleteMyData(session);
    await cloud.deleteAccount();
    await clearBooks().catch(() => {});
    setTabs([]);
    try { localStorage.removeItem(KEY); } catch { /* nothing stored */ }
    forgetProfile();
    clearWords();
    setSession(sessionId()); setName(""); setConfirming(false); setDraft(""); setAnswers({}); setAdult(false); setKeep(false); setChats([]); setPick(""); setQuestion(""); setTalkId(""); setChatBook(undefined); setNoteText(""); setReadText(""); setNamed(false); setTool("chat"); setTabs([]);
    dispatch({ type: "deleted" });
  });

  // the next person on a shared computer must not see this student's work
  const signOut = () => { restart(); forgetProfile(); dispatch({ type: "deleted" }); setAdult(false); setKeep(false); setName(""); setNamed(false); setNoteText(""); setReadText(""); setTool("chat"); setTabs([]); cloud.signOut(); };

  const stage: Stage | null = flow.step === "question_en" ? "en" : flow.step === "question_hi" ? "hi" : flow.step === "retry" ? "retry" : null;
  const report = (type: EventType) => () => log(type, { question_id: flow.questionId });


  useEffect(() => {
    const key = flow.questionId + stage;
    if (!stage || shownKey.current === key) return;
    shownKey.current = key;
    shownAt.current = performance.now();
    log("question_shown", { question_id: flow.questionId, stage });
  }, [stage, flow.questionId]);

  useEffect(() => {
    if (!flow.pair) return;
    setChats((all) => all.some((c) => c.id === flow.questionId)
      ? all.map((c) => (c.id === flow.questionId ? { ...c, flow, answers } : c))
      : [{ id: flow.questionId, flow, answers, pinned: false }, ...all]);
  }, [flow, answers]);

  // shortcut: a long attached file is saved cut to 20000 characters, to stay under the account's size limit
  const remember = (text: string, asked: boolean) => {
    const id = crypto.randomUUID();
    setTalkId(id);
    setChats((all) => [{ id, talk: { text: text.slice(0, 20000), asked, turns: [] }, pinned: false }, ...all]);
  };
  const saveTalk = (done: Talked) => setChats((all) => all.map((c) => (c.id === talkId && c.talk ? { ...c, talk: { ...c.talk, ...done } } : c)));
  const showBook = (book: Book) => {
    const id = chats.find((c) => c.book?.id === book.id)?.id ?? crypto.randomUUID();
    setPick(""); setQuestion(""); setTalkId(id); setReply(null); setError(""); setChatBook(book);
    setChats((all) => (all.some((c) => c.id === id) ? all : [{ id, book: { id: book.id, name: book.name }, pinned: false }, ...all]));
  };
  const restart = () => { try { localStorage.removeItem(OPEN); } catch { /* nothing stored */ } dispatch({ type: "restart" }); setDraft(""); setAnswers({}); setSent([]); setError(""); setPick(""); setQuestion(""); setTalkId(""); setChatBook(undefined); };
  const starting = flow.step === "start" || flow.step === "consent";
  const tooLong = starting && draft.length > 4000;
  const ready = !busy && !tooLong && !!draft.trim() && (starting ? !!name.trim() : !!stage);
  const later = () => { setMenu(false); setSoon(true); setTimeout(() => setSoon(false), 2500); };
  const icon = (d: string) => <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d={d} /></svg>;
  const welcome = starting && !pending && !pick && !chatBook && !question;
  const passage = flow.passage || pending;
  const long = passage.length > 300;
  const narrowClose = () => { if (window.innerWidth <= 736) setSide(false); };
  const open = (c: Chat) => {
    setTool("chat"); setDraft(""); setSent([]); setError(""); setFull(false); setChatBook(undefined); narrowClose();
    dispatch(c.flow ? { type: "open", flow: { ...c.flow, storeAnswers: flow.storeAnswers } } : { type: "restart" });
    setAnswers(c.answers ?? {});
    setPick(c.talk && !c.talk.asked ? c.talk.text : ""); setQuestion(c.talk?.asked ? c.talk.text : ""); setTalkId(c.flow ? "" : c.id);
    if (c.book) listBooks().then((books) => {
      const book = books.find((b) => b.id === c.book!.id);
      if (book) setChatBook(book); else setError(t.bookGone);
    }, () => setError(t.noStore));
  };
  const current = talkId || (flow.pair ? flow.questionId : "");
  const saved = {
    data: chats.find((c) => c.id === current)?.saved ?? {},
    set: (key: string, value: unknown) => setChats((all) => all.map((c) => (c.id === current ? { ...c, saved: { ...c.saved, [key]: value } } : c))),
  };
  useEffect(() => { if (current) try { localStorage.setItem(OPEN, current); } catch { /* storage blocked */ } }, [current]);
  // after a reload the last chat reopens, once consent is given again
  useEffect(() => {
    if (restored.current || flow.step === "consent" || !chats.length) return;
    restored.current = true;
    let last = null;
    try { last = localStorage.getItem(OPEN); } catch { /* storage blocked */ }
    const chat = chats.find((c) => c.id === last);
    if (chat && !current) open(chat);
  }, [flow.step, chats]);
  const title = flow.pair ? chatTitle(flow.pair.key_terms_en) : "";
  const list = (label: string, pinned: boolean) => {
    const items = chats.filter((c) => c.pinned === pinned && titleOf(c).toLowerCase().includes((query ?? "").toLowerCase()));
    return (
      <>
        <h3>{label}</h3>
        {items.map((c) => (
          <div key={c.id} className={c.id === current ? "chat on" : "chat"}>
            <button disabled={busy} onClick={() => open(c)}>{titleOf(c)}</button>
            <button className="pin" aria-label={pinned ? t.unpin : t.pin} title={pinned ? t.unpin : t.pin} onClick={() => setChats(chats.map((x) => (x.id === c.id ? { ...x, pinned: !pinned } : x)))}>{pinned ? "★" : "☆"}</button>
          </div>
        ))}
        {!pinned && !chats.length && <p className="hint">{t.noChats}</p>}
      </>
    );
  };
  const box = reply?.label ?? (starting ? t.passage : t.answer);
  const send = () => { if (!ready) return; if (!starting) submit(stage!, draft); else if (reply) { const text = draft; reply.send(text).then((ok) => ok && setDraft((d) => (d === text ? "" : d))); } else { setChatBook(undefined); const asked = isQuestion(draft); setPick(asked ? "" : draft.trim()); setQuestion(asked ? draft.trim() : ""); remember(draft.trim(), asked); setFull(false); setDraft(""); setError(""); } };

  // the chat stays mounted while hidden, so switching tabs loses nothing
  const openTab = (x: Tab) => { setTool(x); if (x !== "chat" && !tabs.includes(x)) setTabs([...tabs, x]); narrowClose(); };
  const closeTab = (x: Tab) => { setTabs(tabs.filter((y) => y !== x)); setTool("chat"); };
  // the text goes into the box, so the student checks it before anything is made from it
  const attach = async (file?: File) => {
    if (!file) return;
    setMenu(false); setError("");
    // PDFs are kept in the Library on this device; nothing is uploaded here
    if (/\.pdf$/i.test(file.name)) {
      const known = (await listBooks().catch(() => [])).find((b) => b.name === file.name && b.file.size === file.size);
      const book: Book = known ?? { id: crypto.randomUUID(), name: file.name, file, notes: {} };
      showBook(book);
      if (!known) await saveBook(book).then(() => setShelf((n) => n + 1), () => setError(t.noStore));
      return;
    }
    if (file.size > 5 * 1024 * 1024) return setError(t.fileBig);
    setReading(true);
    try {
      const { text } = await api.extract(session, file);
      setChatBook(undefined); setReply(null); setFull(false); setPick(reflow(text)); setQuestion(""); remember(reflow(text), false);
    } catch { setError(t.fileFail); }
    setReading(false);
  };
  const picker = <LangMenu label={t.language} lang={lang} onChange={setLang} />;
  // whole tenths, so repeated steps do not drift to 0.7999999
  const resize = (d: number) => change({ ...settings, textScale: Math.round(settings.textScale * 10 + d) / 10 });
  const me = (text?: string) => text && <div className="me">{text}</div>;
  const bot = (text: string, l: Lang) => <p className="bot question" lang={l}>{text}</p>;
  const result = flow.result;
  const copy = result && verdictCopy[result.verdict];
  const ex = result?.explanation;
  const reports: [EventType, string][] = [["dispute", t.dispute], ["report_hindi", t.badHindi], ["report_unclear", t.unclear]];

  return (
    <>
      <div className={side ? "shell" : "shell closed"} {...((flow.step === "consent" ? { inert: "" } : {}) as object)}>
        {side && (
          <aside>
            <div className="side-top">
              <span className="brand">{t.brand}</span>
              <button className="tool" aria-label={t.search} onClick={() => setQuery(query === null ? "" : null)}>{icon("M11 4a7 7 0 100 14 7 7 0 000-14zM16 16l4 4")}</button>
              <button className="tool" aria-label={t.side} onClick={() => setSide(false)}>{icon("M4 5h16v14H4zM9 5v14")}</button>
            </div>
            {query !== null && <input className="search" autoFocus aria-label={t.search} placeholder={t.search} value={query} onChange={(e) => setQuery(e.target.value)} />}
            <nav>
              <button disabled={busy} onClick={() => { restart(); setTool("chat"); narrowClose(); }}>{icon("M12 5H5v14h14v-7M17 4l3 3-9 9H8v-3z")}{t.fresh}</button>
              <button onClick={() => openTab("books")}>{icon("M5 4v16M10 4v16M14 5l5 15")}{t.lib}</button>
              <button onClick={() => openTab("notes")}>{icon("M6 3h9l4 4v14H6zM9 12h7M9 16h7")}{t.notes}</button>
              <button onClick={() => openTab("reader")}>{icon("M12 6c-2-2-5-2-8-1v13c3-1 6-1 8 1 2-2 5-2 8-1V5c-3-1-6-1-8 1zM12 6v13")}{t.reader}</button>
              <button onClick={() => openTab("revise")}>{icon("M6 3h12v18l-6-4-6 4z")}{t.revise}</button>
              {confirming ? (
                <div className="sub">
                  <p>{cloud.user ? t.delAccountQ : t.delQ}</p>
                  <button className="danger" disabled={busy} onClick={remove}>{t.yes}</button>
                  <button onClick={() => setConfirming(false)}>{t.no}</button>
                </div>
              ) : <button disabled={busy} onClick={() => setConfirming(true)}>{icon("M5 7h14M10 4h4M7 7l1 13h8l1-13")}{t.del}</button>}
              {cloud.enabled && (cloud.user
                ? <button disabled={busy} onClick={signOut}>{icon("M10 4H5v16h5M15 8l4 4-4 4M19 12H9")}{t.signOut}</button>
                : <><button disabled={busy} onClick={cloud.signIn}>{icon("M12 4a4 4 0 100 8 4 4 0 000-8zM4 21c0-4 4-6 8-6s8 2 8 6")}{t.signIn}</button><p className="hint">{t.signInNote}</p></>)}
              {cloud.failed && <p className="error" role="alert">{t.syncFail}</p>}
            </nav>
            <div className="history">
              {chats.some((c) => c.pinned) && list(t.pinned, true)}
              {list(t.recents, false)}
            </div>
            {name.trim() && (
              <div className="user">
                <i aria-hidden="true">{name.trim().slice(0, 2).toUpperCase()}</i>
                <span>{name.trim()}</span>
              </div>
            )}
          </aside>
        )}
        <main className={welcome && tool === "chat" ? "empty" : ""}>
          <header>
            {!side && <button className="tool" aria-label={t.side} onClick={() => setSide(true)}>{icon("M4 5h16v14H4zM9 5v14")}</button>}
            <span className="title">{title}</span>
            <div className="stepper">
              <button aria-label={t.smaller} title={t.smaller} disabled={settings.textScale <= 0.5} onClick={() => resize(-1)}>−</button>
              <span aria-live="polite">{settings.textScale}x</span>
              <button aria-label={t.bigger} title={t.bigger} disabled={settings.textScale >= 1.5} onClick={() => resize(1)}>+</button>
            </div>
            <button className="dysmode" aria-pressed={!!settings.readingFont} onClick={() => change({ ...settings, readingFont: !settings.readingFont })}>{t.font}</button>
            <button className="tool" aria-label={t.contrast} title={t.contrast} aria-pressed={!!settings.contrast} onClick={() => change({ ...settings, contrast: !settings.contrast })}>
              <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M12 6.5a5.5 5.5 0 010 11z" fill="currentColor" stroke="none" /></svg>
            </button>
            <button className="tool" aria-label={t.light} title={t.light} aria-pressed={!!settings.light} onClick={() => change({ ...settings, light: !settings.light })}>{icon(settings.light ? "M20 14A8 8 0 1110 4a7 7 0 0010 10z" : "M12 8a4 4 0 100 8 4 4 0 000-8zM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M19 5l-1.5 1.5M6.500 17.500L5 19")}</button>
            {picker}
          </header>
          {tool !== "chat" && (
            <nav className="tabs">
              {(["chat", ...tabs] as Tab[]).map((x) => <button key={x} aria-current={tool === x ? "page" : undefined} onClick={() => setTool(x)}>{x === "chat" ? title || t.chatTab : x === "notes" ? t.notes : x === "books" ? t.lib : x === "revise" ? t.revise : t.reader}</button>)}
            </nav>
          )}
          {tabs.includes("books") && <div className="scroll" hidden={tool !== "books"}><Books key={shelf} session={session} t={t} /></div>}
          {tabs.includes("notes") && <div className="scroll" hidden={tool !== "notes"}><Notes text={noteText} onText={setNoteText} session={session} t={t} onClose={() => closeTab("notes")} /></div>}
          {tabs.includes("reader") && <div className="scroll" hidden={tool !== "reader"}><Reader text={readText} onText={setReadText} t={t} onClose={() => closeTab("reader")} /></div>}
          {tool === "revise" && <div className="scroll"><Revise t={t} onClose={() => closeTab("revise")} /></div>}
          <div className="chatview" hidden={tool !== "chat"}>
          <div className="scroll">
            <div className="column" aria-live="polite">
              {welcome ? (
                <div className="welcome">
                  <div className="orb" aria-hidden="true" />
                  <p>{named ? `${t.greet}, ${name.trim()}` : t.hello}</p>
                  <h1>{t.ask}</h1>
                </div>
              ) : chatBook && starting && !pending ? (
                <Saved.Provider key={current} value={saved}><ChatBook key={chatBook.id} book={chatBook} session={session} t={t} onReply={setReply} onAsk={(text) => start(name.trim(), text)} /></Saved.Provider>
              ) : question && starting && !pending ? (
                <Saved.Provider key={current} value={saved}><OpenChat key={talkId} question={question} saved={chats.find((c) => c.id === talkId)?.talk} onSave={saveTalk} session={session} t={t} onReply={setReply} /></Saved.Provider>
              ) : pick && starting && !pending ? (
                <>
                  <div className="me">
                    {pick.length > 300 && !full ? pick.slice(0, 300).trimEnd() + "…" : pick}
                    {pick.length > 300 && <button className="more" aria-expanded={full} onClick={() => setFull(!full)}>{full ? t.less + " ˄" : t.more + " ˅"}</button>}
                  </div>
                  <Saved.Provider key={current} value={saved}><TextParts key={pick} text={pick} session={session} t={t} onReply={setReply} onAsk={(text) => start(name.trim(), text)} /></Saved.Provider>
                </>
              ) : (
                <>
                  <div className="me">
                    {long && !full ? passage.slice(0, 300).trimEnd() + "…" : passage}
                    {long && <button className="more" aria-expanded={full} onClick={() => setFull(!full)}>{full ? t.less + " ˄" : t.more + " ˅"}</button>}
                  </div>
                  {flow.pair && <>
                  {bot(flow.pair.question_en, "en")}
                  {me(answers.en)}
                  {flow.enCorrect === false && <><p className="hint">{t.sameQ}</p>{bot(flow.pair!.question_hi, "hi")}{me(answers.hi)}</>}
                  {result && copy && (
                    <div className="bot">
                      <h2 className={result.verdict}>{lang === "hi" ? copy.titleHi : copy.titleEn}</h2>
                      <p>{lang === "hi" ? copy.bodyHi : copy.bodyEn}</p>
                      {ex && (
                        <>
                          {ex.needs_review && <p className="unsure" role="note">{t.unsure}</p>}
                          <p className="pre">{ex.text_hinglish}</p>
                          <Listen text={ex.text_hinglish} t={t} />
                          <Saved.Provider key={current} value={saved}><Pictures key={flow.questionId} text={flow.passage} session={session} /></Saved.Provider>
                          {ex.term_ladder.map((x) => (
                            <dl key={x.term_en}>
                              <dt>English</dt><dd><strong>{x.term_en}</strong></dd>
                              <dt>{t.everyday}</dt><dd lang="hi">{x.everyday_hi}</dd>
                              {x.formal_hi && <><dt>{t.formal}</dt><dd lang="hi">{x.formal_hi}</dd></>}
                            </dl>
                          ))}
                          <p className="hint">{t.source}</p>
                          <blockquote>{ex.source_line}</blockquote>
                        </>
                      )}
                      <div className="chips">
                        {flow.step === "result" && result.verdict === "concept_gap" && <button className="primary" onClick={() => dispatch({ type: "retry_started" })}>{t.again}</button>}
                        {reports.map(([type, label]) => (
                          <button key={type} disabled={sent.includes(type)} onClick={() => { setSent([...sent, type]); report(type)(); if (type === "dispute") dispatch({ type: "dispute" }); }}>{label}</button>
                        ))}
                      </div>
                      {sent.length > 0 && <p className="hint" role="status">{t.noted}</p>}
                    </div>
                  )}
                  {(flow.step === "retry" || flow.step === "done") && bot(flow.pair!.question_en, "en")}
                  {me(answers.retry)}
                  {flow.step === "done" && <p className="bot">{flow.retryCorrect ? t.right : t.notYet}</p>}
                  {me(pending)}
                  </>}
                </>
              )}
              {flow.pair && !pick && !pending && <CopyButton label={t.copy} done={t.copied} text={result && copy ? [lang === "hi" ? copy.titleHi : copy.titleEn, lang === "hi" ? copy.bodyHi : copy.bodyEn, ex?.text_hinglish].filter(Boolean).join("\n\n") : flow.enCorrect === false ? flow.pair.question_hi : flow.pair.question_en} />}
              {busy && <p className="thinking" role="status"><i aria-hidden="true" />{t.thinking}</p>}
              {error && <p className="error" role="alert">{error}</p>}
              <div ref={end} />
            </div>
          </div>
          {(starting || stage) ? (
            <div className={big ? "dock big" : "dock"} onKeyDown={(e) => { if (e.key === "Escape") { setBig(false); setMenu(false); } }}>
              <input ref={fileInput} type="file" hidden data-testid="file" accept=".pdf,.docx,.txt,.png,.jpg,.jpeg,.webp" onChange={(e) => { attach(e.target.files?.[0]); e.target.value = ""; }} />
              {reading && <p className="thinking note" role="status"><i aria-hidden="true" />{t.readingFile}</p>}
              {menu && (
                <div className="menu">
                  <button disabled={!starting || reading} onClick={() => fileInput.current?.click()}>{icon("M20 11l-8.5 8.5a5 5 0 01-7-7L13 4a3.5 3.5 0 015 5l-8.5 8.5a2 2 0 01-3-3L14 7")}<b>{t.upload}</b><span>{t.uploadSub}</span></button>
                  <button onClick={() => { setMenu(false); setPicking(true); }}>{icon("M4 7h16v13H4zM7 4h10")}<b>{t.library}</b><span>{t.librarySub}</span></button>
                </div>
              )}
              <div className={!pending && (big || draft.length > 200) ? "composer tall" : "composer"}>
                <button className="tool" aria-label={t.add} aria-expanded={menu} onClick={() => setMenu(!menu)}>{icon("M12 5v14M5 12h14")}</button>
                <textarea aria-label={box} placeholder={box} rows={1} value={pending ? "" : draft}
                  onChange={(e) => setDraft(e.target.value)} onFocus={() => setMenu(false)}
                  onPaste={(e) => {
                    const text = e.clipboardData.getData("text");
                    if (!starting || reply || !text.includes("\n")) return;
                    e.preventDefault();
                    const { selectionStart: a, selectionEnd: b } = e.currentTarget;
                    setDraft(draft.slice(0, a) + reflow(text) + draft.slice(b));
                  }}
                  onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(); } }} />
                <button className="tool" aria-label={t.dictate} title={t.dictate} onClick={later}>{icon("M12 3a3 3 0 00-3 3v6a3 3 0 006 0V6a3 3 0 00-3-3zM5 11a7 7 0 0014 0M12 18v3")}</button>
                {!pending && (big || draft.length > 200) && <button className="tool grow" aria-label={big ? t.shrink : t.expand} title={big ? t.shrink : t.expand} onClick={() => setBig(!big)}>{icon(big ? "M20 4l-6 6M14 5v5h5M4 20l6-6M5 14h5v5" : "M14 10l6-6M15 4h5v5M10 14l-6 6M4 15v5h5")}</button>}
                {draft.trim() && !pending
                  ? <button className="primary send" aria-label={starting ? t.send : t.check} disabled={!ready} onClick={send}>{icon("M12 19V5M6 11l6-6 6 6")}</button>
                  : <button className="primary send" aria-label={t.voice} title={t.voice} onClick={later}>{icon("M4 10v4M8 6v12M12 9v6M16 5v14M20 10v4")}</button>}
              </div>
              {soon && <p className="hint note" role="status">{t.soon}</p>}
              {draft.length > 3500 && <p className={"note " + (tooLong ? "error" : "hint")}>{tooLong ? t.tooLong : `${draft.length} / 4000`}</p>}
            </div>
          ) : <div className="composer done"><button className="primary" onClick={restart}>{t.fresh}</button></div>}
          </div>
        </main>
      </div>
      {picking && <PickBook t={t} onClose={() => setPicking(false)} onPick={(b) => { setPicking(false); showBook(b); }} />}
      {flow.step === "consent" && !named && (
        <div className="overlay">
          <form className="modal" role="dialog" aria-modal="true" aria-labelledby="nt" onSubmit={(e) => { e.preventDefault(); if (name.trim()) setNamed(true); }}>
            <div className="modal-head"><h2 id="nt">{t.hello}</h2>{picker}</div>
            <label className="field">{t.name}<input autoFocus maxLength={60} autoComplete="given-name" value={name} onChange={(e) => setName(e.target.value)} /></label>
            <button className="primary" disabled={!name.trim()}>{t.next}</button>
          </form>
        </div>
      )}
      {flow.step === "consent" && named && (
        <div className="overlay">
          <div className="modal" role="dialog" aria-modal="true" aria-labelledby="ct">
            <div className="modal-head"><h2 id="ct">{t.hiName} {name.trim()}, {t.consentTitle}</h2>{picker}</div>
            <p>{t.consent}</p>{!cloud.user && <p>{t.tabNote}</p>}{cloud.enabled && <p>{t.signInNote}</p>}
            <label><input type="checkbox" checked={adult} onChange={(e) => setAdult(e.target.checked)} />{t.adult}</label>
            <label><input type="checkbox" checked={keep} onChange={(e) => setKeep(e.target.checked)} />{t.keep}</label>
            <button className="primary" disabled={!adult} onClick={() => { log("consent", { store_answers: keep }, ""); dispatch({ type: "consented", storeAnswers: keep }); }}>{t.go}</button>
          </div>
        </div>
      )}
    </>
  );
}
