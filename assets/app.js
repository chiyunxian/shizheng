(() => {
  "use strict";

  const STORAGE_KEY = "shizheng.progress.v1";
  const PREFS_KEY = "shizheng.prefs.v1";

  const sectionDefs = [
    { key: "domestic", name: "国内时政", short: "国内", questions: [...(window.DOMESTIC_PART1 || []), ...(window.DOMESTIC_PART2 || [])] },
    { key: "international", name: "国际时政", short: "国际", questions: window.INTERNATIONAL_QUESTIONS || [] }
  ];

  const allQuestions = [];
  const questionMap = new Map();
  const sectionMap = new Map();

  sectionDefs.forEach((section) => {
    section.questions = section.questions.map((q, idx) => {
      const item = {
        ...q,
        id: `${section.key === "domestic" ? "d" : "i"}-${q.n || idx + 1}`,
        section: section.key,
        sectionName: section.name
      };
      allQuestions.push(item);
      questionMap.set(item.id, item);
      return item;
    });
    sectionMap.set(section.key, section);
  });

  const $ = (id) => document.getElementById(id);
  const els = {
    quizCard: $("quizCard"),
    sectionName: $("sectionName"),
    questionNo: $("questionNo"),
    typeBadge: $("typeBadge"),
    noteBadge: $("noteBadge"),
    progressFill: $("progressFill"),
    qIndex: $("qIndex"),
    stem: $("stem"),
    typeHint: $("typeHint"),
    typeHintTitle: $("typeHintTitle"),
    typeHintText: $("typeHintText"),
    typeProgress: $("typeProgress"),
    answerReveal: $("answerReveal"),
    options: $("options"),
    resultBanner: $("resultBanner"),
    explainPanel: $("explainPanel"),
    explainText: $("explainText"),
    noteBox: $("noteBox"),
    noteText: $("noteText"),
    explainToggle: $("explainToggle"),
    submitBtn: $("submitBtn"),
    nextBtn: $("nextBtn"),
    prevBtn: $("prevBtn"),
    keyHint: $("keyHint"),
    statDone: $("statDone"),
    statRate: $("statRate"),
    statWrong: $("statWrong"),
    scopeCount: $("scopeCount"),
    orderToggle: $("orderToggle"),
    orderDesc: $("orderDesc"),
    wrongToggle: $("wrongToggle"),
    wrongDesc: $("wrongDesc"),
    questionGrid: $("questionGrid"),
    sidebar: $("sidebar"),
    navToggle: $("navToggle"),
    closeNav: $("closeNav"),
    drawerOverlay: $("drawerOverlay"),
    resetBtn: $("resetBtn"),
    resetModal: $("resetModal"),
    confirmReset: $("confirmReset"),
    doneModal: $("doneModal"),
    doneText: $("doneText"),
    doneCorrect: $("doneCorrect"),
    doneWrong: $("doneWrong"),
    doneRate: $("doneRate"),
    reviewWrongBtn: $("reviewWrongBtn"),
    toast: $("toast"),
    modeHint: $("modeHint")
  };

  const safeParse = (raw, fallback) => {
    try {
      const value = JSON.parse(raw);
      return value && typeof value === "object" ? value : fallback;
    } catch (error) {
      return fallback;
    }
  };

  let records = safeParse((() => {
    try { return localStorage.getItem(STORAGE_KEY); } catch (error) { return null; }
  })(), {});
  if (!records || Array.isArray(records)) records = {};

  const prefs = safeParse((() => {
    try { return localStorage.getItem(PREFS_KEY); } catch (error) { return null; }
  })(), {});
  let mode = prefs.mode === "memorize" ? "memorize" : "practice";
  let scope = ["all", "domestic", "international"].includes(prefs.scope) ? prefs.scope : "all";
  let order = prefs.order === "random" ? "random" : "sequence";
  let onlyWrong = false;

  let queue = [];
  let index = 0;
  let selected = [];
  let submitted = false;
  let showExplain = false;
  let toastTimer = 0;

  const normalizeRecords = () => {
    const clean = {};
    Object.keys(records).forEach((id) => {
      const q = questionMap.get(id);
      const rec = records[id];
      if (!q || !rec || !Array.isArray(rec.selected)) return;
      const valid = rec.selected.filter((key) => q.options && Object.prototype.hasOwnProperty.call(q.options, key));
      if (!valid.length) return;
      clean[id] = {
        selected: Array.from(new Set(valid)).sort(),
        correct: Boolean(rec.correct),
        at: Number(rec.at) || 0
      };
    });
    records = clean;
  };

  normalizeRecords();

  const saveRecords = () => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
    } catch (error) {
      /* storage can be unavailable in private contexts */
    }
  };

  const savePrefs = () => {
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify({ mode, scope, order }));
    } catch (error) {
      /* ignore */
    }
  };

  const scopeQuestions = () => {
    if (scope === "all") return allQuestions;
    return (sectionMap.get(scope) || { questions: [] }).questions;
  };

  const wrongQuestions = () => scopeQuestions().filter((q) => records[q.id] && !records[q.id].correct);

  const shuffle = (list) => {
    const arr = [...list];
    for (let i = arr.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  };

  const buildQueue = (keepId) => {
    let list = scopeQuestions();
    if (onlyWrong) list = list.filter((q) => records[q.id] && !records[q.id].correct);
    if (order === "random") list = shuffle(list);
    queue = list;
    if (keepId) {
      const nextIndex = queue.findIndex((q) => q.id === keepId);
      index = nextIndex >= 0 ? nextIndex : 0;
    } else {
      index = 0;
    }
    if (index >= queue.length) index = Math.max(0, queue.length - 1);
  };

  const current = () => queue[index] || null;

  const formatAnswer = (letters) => (letters || []).join("、");

  const answerMatches = (q, choice) => {
    const a = [...q.answer].sort().join("");
    const b = [...choice].sort().join("");
    return a === b;
  };

  const toast = (message) => {
    clearTimeout(toastTimer);
    els.toast.textContent = message;
    els.toast.classList.add("is-visible");
    toastTimer = window.setTimeout(() => {
      els.toast.classList.remove("is-visible");
    }, 2200);
  };

  const closeDrawer = () => {
    els.sidebar.classList.remove("is-open");
    els.drawerOverlay.hidden = true;
    els.navToggle.setAttribute("aria-expanded", "false");
  };

  const openDrawer = () => {
    els.sidebar.classList.add("is-open");
    els.drawerOverlay.hidden = false;
    els.navToggle.setAttribute("aria-expanded", "true");
  };

  const closeModals = () => {
    els.resetModal.hidden = true;
    els.doneModal.hidden = true;
  };

  const updateHash = () => {
    const q = current();
    if (!q) return;
    try {
      history.replaceState(null, "", `#${q.id}`);
    } catch (error) {
      /* ignore */
    }
  };

  const scrollToCard = () => {
    if (!els.quizCard) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      els.quizCard.scrollIntoView({ block: "start" });
    } else {
      els.quizCard.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  const animateCard = () => {
    els.quizCard.classList.remove("is-swapping");
    void els.quizCard.offsetWidth;
    els.quizCard.classList.add("is-swapping");
  };

  const setModeUI = () => {
    document.querySelectorAll(".mode-btn").forEach((btn) => {
      const active = btn.dataset.mode === mode;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-selected", String(active));
    });
    els.modeHint.textContent = mode === "practice"
      ? "刷题模式：选择答案后提交，即时判分并显示解析。"
      : "背题模式：正确答案直接标注，解析默认收起。";
  };

  const setScopeUI = () => {
    document.querySelectorAll(".scope-btn").forEach((btn) => {
      const active = btn.dataset.scope === scope;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", String(active));
    });
    els.scopeCount.textContent = `${scopeQuestions().length} 题`;
  };

  const setToggleUI = () => {
    els.orderToggle.setAttribute("aria-pressed", String(order === "random"));
    els.orderToggle.querySelector("span").textContent = order === "random" ? "顺序" : "随机";
    els.orderDesc.textContent = order === "random" ? "随机打乱题目" : "按题库顺序";
    els.wrongToggle.setAttribute("aria-pressed", String(onlyWrong));
    els.wrongToggle.querySelector("span").textContent = onlyWrong ? "关闭" : "开启";
    els.wrongDesc.textContent = onlyWrong ? `当前 ${queue.length} 道错题` : "只练做错的题";
  };

  const renderStats = () => {
    const list = scopeQuestions();
    const answered = list.filter((q) => records[q.id]);
    const correct = answered.filter((q) => records[q.id].correct).length;
    const wrong = answered.length - correct;
    els.statDone.textContent = String(answered.length);
    els.statRate.textContent = answered.length ? `${Math.round((correct / answered.length) * 100)}%` : "—";
    els.statWrong.textContent = String(wrong);
  };

  const renderGrid = () => {
    els.questionGrid.textContent = "";
    const visibleSections = sectionDefs.filter((section) => scope === "all" || section.key === scope);

    if (!queue.length) {
      const empty = document.createElement("div");
      empty.className = "grid-empty";
      empty.textContent = "当前范围暂无题目";
      els.questionGrid.appendChild(empty);
      return;
    }

    visibleSections.forEach((section) => {
      const items = queue.filter((q) => q.section === section.key);
      if (!items.length) return;
      const group = document.createElement("div");
      group.className = "grid-group";
      const label = document.createElement("div");
      label.className = "grid-label";
      label.innerHTML = `<span>${section.name}</span><span>${items.length} 题</span>`;
      const cells = document.createElement("div");
      cells.className = "grid-cells";

      items.forEach((q) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "q-cell";
        btn.textContent = String(q.n);
        btn.title = `${section.name}第 ${q.n} 题`;
        btn.setAttribute("aria-label", `${section.name}第 ${q.n} 题`);
        const rec = records[q.id];
        if (rec) btn.classList.add(rec.correct ? "is-correct" : "is-wrong");
        if (q.note) btn.classList.add("has-note");
        if (current() && current().id === q.id) btn.classList.add("is-current");
        btn.addEventListener("click", () => {
          jumpTo(q.id);
          if (window.matchMedia("(max-width: 1000px)").matches) closeDrawer();
        });
        cells.appendChild(btn);
      });

      group.appendChild(label);
      group.appendChild(cells);
      els.questionGrid.appendChild(group);
    });

    const currentCell = els.questionGrid.querySelector(".q-cell.is-current");
    if (currentCell) {
      requestAnimationFrame(() => {
        currentCell.scrollIntoView({ block: "nearest", inline: "nearest" });
      });
    }
  };

  const renderAnswerReveal = (q) => {
    els.answerReveal.textContent = "";
    const label = document.createElement("span");
    label.className = "answer-label";
    label.textContent = "正确答案";
    const letters = document.createElement("span");
    letters.className = "answer-letters";
    q.answer.forEach((key) => {
      const item = document.createElement("span");
      item.className = "answer-letter";
      item.textContent = key;
      letters.appendChild(item);
    });
    const type = document.createElement("span");
    type.className = "answer-type";
    type.textContent = q.type === "multi" ? "多选题 · 答案已全部标出" : "单选题 · 答案已标出";
    els.answerReveal.appendChild(label);
    els.answerReveal.appendChild(letters);
    els.answerReveal.appendChild(type);

    if (q.note) {
      const note = document.createElement("span");
      note.className = "answer-note";
      note.textContent = "原卷注";
      els.answerReveal.appendChild(note);
    }
    els.answerReveal.hidden = false;
  };

  const renderOptions = (q) => {
    els.options.textContent = "";
    els.options.dataset.type = q.type;
    const isMemorize = mode === "memorize";
    const rec = records[q.id];
    const locked = !isMemorize && Boolean(rec);
    if (!isMemorize && rec) selected = [...rec.selected].sort();

    Object.keys(q.options).forEach((key) => {
      const el = document.createElement(isMemorize ? "div" : "button");
      if (!isMemorize) {
        el.type = "button";
        el.setAttribute("aria-pressed", String(selected.includes(key)));
      }
      el.className = "option";
      el.dataset.key = key;

      const keyEl = document.createElement("span");
      keyEl.className = "opt-key";
      keyEl.textContent = key;
      const textEl = document.createElement("span");
      textEl.className = "opt-text";
      textEl.textContent = q.options[key];
      const markEl = document.createElement("span");
      markEl.className = "opt-mark";
      el.appendChild(keyEl);
      el.appendChild(textEl);
      el.appendChild(markEl);

      if (isMemorize) {
        if (q.answer.includes(key)) {
          el.classList.add("is-correct");
          markEl.textContent = "答案";
          markEl.classList.add("mark-answer");
        }
      } else if (rec) {
        el.classList.add("is-locked");
        if (q.answer.includes(key)) {
          el.classList.add("is-correct");
          markEl.textContent = "✓ 正确";
          markEl.classList.add("mark-correct");
        }
        if (selected.includes(key) && !q.answer.includes(key)) {
          el.classList.add("is-wrong");
          markEl.textContent = "✗ 错选";
          markEl.classList.add("mark-wrong");
        }
        if (!q.answer.includes(key) && !selected.includes(key)) {
          el.classList.add("is-dimmed");
        }
        el.setAttribute("aria-disabled", "true");
      } else {
        el.classList.toggle("is-selected", selected.includes(key));
        markEl.classList.add("opt-control", q.type === "multi" ? "is-checkbox" : "is-radio");
        markEl.setAttribute("aria-hidden", "true");
        el.addEventListener("click", () => selectOption(key));
      }

      els.options.appendChild(el);
    });
  };

  const renderResult = (q, rec) => {
    els.resultBanner.textContent = "";
    els.resultBanner.className = "result-banner" + (rec.correct ? "" : " is-wrong");
    const icon = document.createElement("span");
    icon.className = "result-icon";
    icon.textContent = rec.correct ? "✓" : "✕";
    const copy = document.createElement("div");
    copy.className = "result-copy";
    const title = document.createElement("strong");
    title.textContent = rec.correct ? "回答正确" : "回答错误";
    const answerInfo = document.createElement("span");
    answerInfo.innerHTML = `正确答案 <b>${formatAnswer(q.answer)}</b> · 你的答案 <b>${formatAnswer(rec.selected)}</b>`;
    copy.appendChild(title);
    copy.appendChild(answerInfo);
    const redo = document.createElement("button");
    redo.type = "button";
    redo.className = "redo-btn";
    redo.textContent = "重做本题";
    redo.addEventListener("click", redoCurrent);
    els.resultBanner.appendChild(icon);
    els.resultBanner.appendChild(copy);
    els.resultBanner.appendChild(redo);
    els.resultBanner.hidden = false;
  };

  const renderExplain = (q, visible) => {
    els.explainText.textContent = q.explain;
    if (q.note) {
      els.noteText.textContent = q.note;
      els.noteBox.hidden = false;
    } else {
      els.noteBox.hidden = true;
    }
    els.explainPanel.hidden = !visible;
  };

  const renderEmpty = () => {
    els.sectionName.textContent = "错题本";
    els.questionNo.textContent = "暂无题目";
    els.typeBadge.hidden = true;
    els.noteBadge.hidden = true;
    els.typeHint.hidden = true;
    els.qIndex.textContent = "00";
    els.stem.textContent = "当前范围还没有错题。";
    els.options.textContent = "";
    els.answerReveal.hidden = true;
    els.resultBanner.hidden = true;
    els.explainPanel.hidden = true;
    els.explainToggle.hidden = true;
    els.submitBtn.hidden = true;
    els.nextBtn.hidden = true;
    els.prevBtn.disabled = true;
    els.progressFill.style.width = "0%";
    els.keyHint.textContent = "继续保持";

    const back = document.createElement("button");
    back.type = "button";
    back.className = "btn btn-primary empty-back";
    back.textContent = "返回全部题目";
    back.addEventListener("click", () => {
      onlyWrong = false;
      buildQueue();
      resetTransient();
      renderAll();
      toast("已返回全部题目");
    });
    els.options.appendChild(back);
  };

  const renderQuestion = () => {
    const q = current();
    if (!q) {
      renderEmpty();
      return;
    }

    els.typeBadge.hidden = false;
    els.noteBadge.hidden = !q.note;
    els.typeHint.hidden = false;
    els.sectionName.textContent = q.sectionName;
    els.questionNo.textContent = onlyWrong
      ? `错题重练 · 第 ${index + 1} / ${queue.length} 题`
      : `第 ${q.n} 题 / 共 ${sectionMap.get(q.section).questions.length} 题`;
    els.qIndex.textContent = String(q.n).padStart(2, "0");
    els.stem.textContent = q.stem;
    els.progressFill.style.width = `${queue.length ? ((index + 1) / queue.length) * 100 : 0}%`;
    els.prevBtn.disabled = index <= 0;

    const rec = records[q.id];

    if (mode === "practice") {
      submitted = Boolean(rec);
      if (rec) selected = [...rec.selected].sort();
      else selected = [];
    } else {
      submitted = false;
      selected = [];
    }

    const isMulti = q.type === "multi";
    els.typeBadge.textContent = isMulti ? "多选题" : "单选题";
    els.typeBadge.classList.toggle("is-multi", isMulti);
    els.typeHint.classList.toggle("is-multi", isMulti);
    els.typeHintTitle.textContent = isMulti ? "多选题" : "单选题";
    if (mode === "memorize") {
      els.typeHintText.textContent = isMulti ? "正确答案已全部标出" : "正确答案已标出";
    } else if (submitted) {
      els.typeHintText.textContent = isMulti ? "已按所选答案判定，少选、多选、错选均不得分" : "已按所选答案判定";
    } else {
      els.typeHintText.textContent = isMulti ? "请选出所有正确项，少选、多选、错选均不得分" : "请选择 1 个正确答案";
    }
    els.typeProgress.hidden = !(mode === "practice" && isMulti);
    els.typeProgress.textContent = submitted ? `你选了 ${selected.length} 项` : `已选 ${selected.length} 项`;
    els.typeProgress.classList.toggle("has-selection", selected.length > 0);
    els.submitBtn.textContent = isMulti ? "提交多选答案" : "提交答案";

    renderOptions(q);
    els.answerReveal.hidden = mode !== "memorize";
    if (mode === "memorize") renderAnswerReveal(q);

    if (mode === "practice") {
      els.submitBtn.hidden = submitted;
      els.submitBtn.disabled = selected.length === 0;
      els.nextBtn.hidden = !submitted;
      els.nextBtn.disabled = false;
      els.nextBtn.textContent = index >= queue.length - 1 ? "完成本轮" : "下一题";
      els.explainToggle.hidden = true;
      els.keyHint.textContent = submitted ? "Enter 下一题 · ←→ 切题" : "A–D 选择 · Enter 提交";
      if (rec) {
        renderResult(q, rec);
        renderExplain(q, true);
      } else {
        els.resultBanner.hidden = true;
        els.explainPanel.hidden = true;
      }
    } else {
      els.submitBtn.hidden = true;
      els.nextBtn.hidden = false;
      els.nextBtn.textContent = index >= queue.length - 1 ? "已是最后一题" : "下一题";
      els.nextBtn.disabled = index >= queue.length - 1;
      els.explainToggle.hidden = false;
      els.explainToggle.textContent = showExplain ? "收起解析" : "查看解析";
      els.keyHint.textContent = "Enter 下一题 · ←→ 切题";
      els.resultBanner.hidden = true;
      renderExplain(q, showExplain);
    }
  };

  const renderAll = () => {
    setModeUI();
    setScopeUI();
    setToggleUI();
    renderStats();
    renderQuestion();
    renderGrid();
  };

  const resetTransient = () => {
    selected = [];
    submitted = false;
    showExplain = false;
  };

  function selectOption(key) {
    if (mode !== "practice" || submitted) return;
    const q = current();
    if (!q) return;
    if (q.type === "multi") {
      if (selected.includes(key)) selected = selected.filter((item) => item !== key);
      else selected = [...selected, key].sort();
    } else {
      selected = [key];
    }
    document.querySelectorAll("#options .option").forEach((el) => {
      el.classList.toggle("is-selected", selected.includes(el.dataset.key));
      el.setAttribute("aria-pressed", String(selected.includes(el.dataset.key)));
    });
    const qType = q.type;
    if (qType === "multi") {
      els.typeProgress.textContent = `已选 ${selected.length} 项`;
      els.typeProgress.classList.toggle("has-selection", selected.length > 0);
    }
    els.submitBtn.disabled = selected.length === 0;
  }

  function submitAnswer() {
    if (mode !== "practice" || submitted) return;
    const q = current();
    if (!q || !selected.length) return;
    const correct = answerMatches(q, selected);
    records[q.id] = {
      selected: [...selected].sort(),
      correct,
      at: Date.now()
    };
    saveRecords();
    submitted = true;
    renderAll();
    toast(correct ? "回答正确" : "回答错误，已加入错题本");
    requestAnimationFrame(() => {
      if (window.innerWidth <= 760) {
        els.resultBanner.scrollIntoView({ behavior: "smooth", block: "nearest" });
      }
    });
  }

  function redoCurrent() {
    const q = current();
    if (!q) return;
    delete records[q.id];
    saveRecords();
    resetTransient();
    renderAll();
    toast("已清除本题记录，可以重做");
  }

  function jumpTo(id) {
    const target = queue.findIndex((q) => q.id === id);
    if (target < 0) return;
    if (target === index) {
      updateHash();
      return;
    }
    index = target;
    resetTransient();
    renderAll();
    animateCard();
    updateHash();
    scrollToCard();
  }

  function go(delta) {
    const target = index + delta;
    if (target < 0 || target >= queue.length) return;
    index = target;
    resetTransient();
    renderAll();
    animateCard();
    updateHash();
    scrollToCard();
  }

  function nextQuestion() {
    if (mode === "practice") {
      if (!submitted) return;
      if (index < queue.length - 1) {
        go(1);
      } else {
        openDone();
      }
    } else if (index < queue.length - 1) {
      go(1);
    }
  }

  function openDone() {
    const answered = queue.filter((q) => records[q.id]);
    const correct = answered.filter((q) => records[q.id].correct).length;
    const wrong = answered.length - correct;
    els.doneText.textContent = `本轮 ${queue.length} 题，已完成 ${answered.length} 题。`;
    els.doneCorrect.textContent = String(correct);
    els.doneWrong.textContent = String(wrong);
    els.doneRate.textContent = answered.length ? `${Math.round((correct / answered.length) * 100)}%` : "—";
    els.reviewWrongBtn.hidden = wrong === 0;
    els.reviewWrongBtn.textContent = "复习错题";
    els.doneModal.hidden = false;
  }

  function switchMode(nextMode) {
    if (nextMode === mode) return;
    mode = nextMode;
    savePrefs();
    resetTransient();
    setModeUI();
    renderQuestion();
    renderGrid();
    toast(mode === "practice" ? "已切换到刷题模式" : "已切换到背题模式，答案直接显示");
  }

  function switchScope(nextScope) {
    if (nextScope === scope) {
      closeDrawer();
      return;
    }
    scope = nextScope;
    savePrefs();
    if (onlyWrong && !wrongQuestions().length) onlyWrong = false;
    buildQueue();
    resetTransient();
    renderAll();
    updateHash();
    if (window.matchMedia("(max-width: 1000px)").matches) closeDrawer();
  }

  function toggleOrder() {
    order = order === "random" ? "sequence" : "random";
    savePrefs();
    buildQueue(current() ? current().id : null);
    resetTransient();
    renderAll();
    updateHash();
    toast(order === "random" ? "已随机打乱题目" : "已恢复题库顺序");
  }

  function toggleWrong() {
    if (!onlyWrong && !wrongQuestions().length) {
      toast("当前范围还没有错题");
      return;
    }
    onlyWrong = !onlyWrong;
    buildQueue();
    resetTransient();
    renderAll();
    updateHash();
    toast(onlyWrong ? `已进入错题重练（${queue.length} 题）` : "已退出错题重练");
    if (window.matchMedia("(max-width: 1000px)").matches) closeDrawer();
  }

  function openReset() {
    els.resetModal.hidden = false;
  }

  function resetAll() {
    records = {};
    saveRecords();
    els.resetModal.hidden = true;
    onlyWrong = false;
    buildQueue(current() ? current().id : null);
    resetTransient();
    renderAll();
    updateHash();
    toast("全部进度已重置");
  }

  function toggleExplanation() {
    if (mode !== "memorize") return;
    showExplain = !showExplain;
    els.explainToggle.textContent = showExplain ? "收起解析" : "查看解析";
    renderExplain(current(), showExplain);
  }

  // events
  document.querySelectorAll(".mode-btn").forEach((btn) => {
    btn.addEventListener("click", () => switchMode(btn.dataset.mode));
  });

  document.querySelectorAll(".scope-btn").forEach((btn) => {
    btn.addEventListener("click", () => switchScope(btn.dataset.scope));
  });

  els.orderToggle.addEventListener("click", toggleOrder);
  els.wrongToggle.addEventListener("click", toggleWrong);
  els.submitBtn.addEventListener("click", submitAnswer);
  els.nextBtn.addEventListener("click", nextQuestion);
  els.prevBtn.addEventListener("click", () => go(-1));
  els.explainToggle.addEventListener("click", toggleExplanation);
  els.navToggle.addEventListener("click", () => {
    if (els.sidebar.classList.contains("is-open")) closeDrawer();
    else openDrawer();
  });
  els.closeNav.addEventListener("click", closeDrawer);
  els.drawerOverlay.addEventListener("click", closeDrawer);
  els.resetBtn.addEventListener("click", openReset);
  els.confirmReset.addEventListener("click", resetAll);
  els.reviewWrongBtn.addEventListener("click", () => {
    els.doneModal.hidden = true;
    onlyWrong = true;
    buildQueue();
    resetTransient();
    renderAll();
    updateHash();
    if (!queue.length) {
      onlyWrong = false;
      buildQueue();
      renderAll();
      toast("本轮没有错题");
      return;
    }
    toast(`开始复习 ${queue.length} 道错题`);
  });

  document.querySelectorAll("[data-close-modal]").forEach((btn) => {
    btn.addEventListener("click", closeModals);
  });

  [els.resetModal, els.doneModal].forEach((modal) => {
    modal.addEventListener("click", (event) => {
      if (event.target === modal) modal.hidden = true;
    });
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      closeModals();
      closeDrawer();
      return;
    }

    const modalOpen = !els.resetModal.hidden || !els.doneModal.hidden;
    if (modalOpen) return;

    const target = event.target;
    const isButton = target && target.closest && target.closest("button, a, input, textarea, select");
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      go(-1);
      return;
    }
    if (event.key === "ArrowRight") {
      event.preventDefault();
      go(1);
      return;
    }
    if (event.key === "Enter") {
      if (isButton) {
        if (mode === "practice" && !submitted && selected.length && target.closest(".option")) {
          event.preventDefault();
          submitAnswer();
        }
        return;
      }
      event.preventDefault();
      if (mode === "practice") {
        if (submitted) nextQuestion();
        else submitAnswer();
      } else {
        nextQuestion();
      }
      return;
    }
    if (event.key.length !== 1 || event.ctrlKey || event.metaKey || event.altKey) return;
    const key = event.key.toUpperCase();
    if (!["A", "B", "C", "D"].includes(key)) return;
    if (mode !== "practice" || submitted) return;
    const q = current();
    if (!q || !q.options[key]) return;
    event.preventDefault();
    selectOption(key);
  });

  // initial route
  const hashId = decodeURIComponent((window.location.hash || "").replace(/^#/, ""));
  if (hashId && questionMap.has(hashId)) {
    const q = questionMap.get(hashId);
    if (scope !== "all" && scope !== q.section) scope = q.section;
  }

  buildQueue(hashId && questionMap.has(hashId) ? hashId : null);
  if (!queue.length) onlyWrong = false;

  setModeUI();
  renderAll();
  updateHash();
})();
