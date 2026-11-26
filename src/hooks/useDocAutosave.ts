/**
 * 项目文档自动保存 + 本地草稿 + 版本冲突处理（v2.29.0）
 *
 * - 输入变更后 1.2s 防抖自动保存（`project_doc_update`）
 * - 每次输入同步写入 localStorage 草稿（崩溃 / 关窗后可恢复）
 * - 保存成功清空草稿；服务端版本不一致时进入 conflict 状态
 * - 冲突时 UI 提供「重新加载服务端」或「保留我的修改（force 覆盖）」
 */

import { useCallback, useEffect, useRef, useState } from "react";

import { useUpdateProjectDoc } from "@/hooks/useProjectDocs";
import { classifyDocSaveError } from "@/lib/errors";
import type { ProjectDoc } from "@/types/projectDoc";

export type DocSaveStatus = "saved" | "dirty" | "saving" | "conflict" | "error";

export interface DocDraft {
  title: string;
  content: string;
  base_version: number;
  saved_at: string;
}

const AUTOSAVE_DELAY = 1200;

export function docDraftKey(docId: string): string {
  return `vada:project-doc-draft:${docId}`;
}

export function readDocDraft(docId: string): DocDraft | null {
  try {
    const raw = localStorage.getItem(docDraftKey(docId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<DocDraft>;
    if (typeof parsed.title !== "string" || typeof parsed.content !== "string") return null;
    return {
      title: parsed.title,
      content: parsed.content,
      base_version: typeof parsed.base_version === "number" ? parsed.base_version : 1,
      saved_at: typeof parsed.saved_at === "string" ? parsed.saved_at : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export function writeDocDraft(docId: string, draft: DocDraft): void {
  try {
    localStorage.setItem(docDraftKey(docId), JSON.stringify(draft));
  } catch {
    // 存储配额不足时静默忽略，自动保存仍会写数据库
  }
}

export function clearDocDraft(docId: string): void {
  try {
    localStorage.removeItem(docDraftKey(docId));
  } catch {
    // ignore
  }
}

export function useDocAutosave(doc: ProjectDoc | undefined) {
  const update = useUpdateProjectDoc();
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [status, setStatus] = useState<DocSaveStatus>("saved");
  const [error, setError] = useState<string | null>(null);
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
  const [pendingDraft, setPendingDraft] = useState<DocDraft | null>(null);

  const docIdRef = useRef<string | null>(null);
  const baseRef = useRef(1);
  const titleRef = useRef("");
  const contentRef = useRef("");
  const statusRef = useRef<DocSaveStatus>("saved");
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const setSaveStatus = useCallback((next: DocSaveStatus) => {
    statusRef.current = next;
    setStatus(next);
  }, []);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const saveRef = useRef<(options?: { snapshot?: boolean; force?: boolean }) => Promise<ProjectDoc | null>>(
    async () => null,
  );
  /** 串行化保存，避免自动保存与手动保存并发触发假冲突 */
  const queueRef = useRef<Promise<ProjectDoc | null>>(Promise.resolve(null));

  const persistDraft = useCallback(() => {
    const id = docIdRef.current;
    if (!id) return;
    writeDocDraft(id, {
      title: titleRef.current,
      content: contentRef.current,
      base_version: baseRef.current,
      saved_at: new Date().toISOString(),
    });
  }, []);

  const save = useCallback(
    (options?: { snapshot?: boolean; force?: boolean }): Promise<ProjectDoc | null> => {
      const requestedDocId = docIdRef.current;
      const execute = async (): Promise<ProjectDoc | null> => {
        // 排队期间切换了文档：旧文档内容已写入本地草稿，放弃本次保存
        if (!requestedDocId || docIdRef.current !== requestedDocId) return null;
        const id = requestedDocId;
        clearTimer();
        // 在真正执行时读取最新草稿与版本号（排队期间的输入也一并保存）
        const sentTitle = titleRef.current;
        const sentContent = contentRef.current;
        const base = baseRef.current;
        const snapshot = options?.snapshot ?? false;
        const force = options?.force ?? false;
        setSaveStatus("saving");
        setError(null);
        try {
          const result = await update.mutateAsync({
            id,
            input: {
              title: sentTitle,
              content: sentContent,
              base_version: base,
              snapshot,
              force,
            },
          });
          baseRef.current = result.version;
          setLastSavedAt(result.updated_at);
          const unchanged =
            titleRef.current === sentTitle && contentRef.current === sentContent;
          if (unchanged) {
            if (result.title !== sentTitle) {
              titleRef.current = result.title;
              setTitle(result.title);
            }
            clearDocDraft(id);
            setSaveStatus("saved");
          } else {
            // 保存期间继续输入：保留草稿并安排下一轮
            setSaveStatus("dirty");
            timerRef.current = setTimeout(() => {
              void saveRef.current();
            }, AUTOSAVE_DELAY);
          }
          return result;
        } catch (e) {
          // v2.30.8：按结构化 code 判定冲突，不再匹配中文文案
          const { status, message } = classifyDocSaveError(e);
          if (status === "conflict") {
            setSaveStatus("conflict");
            setError(message);
          } else {
            setSaveStatus("error");
            setError(message || "保存失败");
          }
          return null;
        }
      };
      const next = queueRef.current.then(execute, execute);
      queueRef.current = next.catch(() => null);
      return next;
    },
    [clearTimer, setSaveStatus, update],
  );

  useEffect(() => {
    saveRef.current = save;
  }, [save]);

  const schedule = useCallback(
    (delay = AUTOSAVE_DELAY) => {
      clearTimer();
      timerRef.current = setTimeout(() => {
        void saveRef.current();
      }, delay);
    },
    [clearTimer],
  );

  // 切换文档：取消旧文档的待执行保存，载入服务端内容 + 检查本地草稿
  useEffect(() => {
    if (!doc || docIdRef.current === doc.id) return;
    clearTimer();
    docIdRef.current = doc.id;
    baseRef.current = doc.version;
    titleRef.current = doc.title;
    contentRef.current = doc.content;
    setTitle(doc.title);
    setContent(doc.content);
    setLastSavedAt(doc.updated_at);
    setError(null);
    setSaveStatus("saved");
    const draft = readDocDraft(doc.id);
    if (draft && (draft.title !== doc.title || draft.content !== doc.content)) {
      setPendingDraft(draft);
    } else {
      if (draft) clearDocDraft(doc.id);
      setPendingDraft(null);
    }
  }, [clearTimer, doc, setSaveStatus]);

  // 外部（版本恢复 / 其它窗口）更新且本地无未保存修改时同步
  useEffect(() => {
    if (!doc || docIdRef.current !== doc.id) return;
    if (doc.version === baseRef.current) return;
    if (statusRef.current !== "saved") return;
    baseRef.current = doc.version;
    titleRef.current = doc.title;
    contentRef.current = doc.content;
    setTitle(doc.title);
    setContent(doc.content);
    setLastSavedAt(doc.updated_at);
  }, [doc]);

  useEffect(() => () => clearTimer(), [clearTimer]);

  const changeTitle = useCallback(
    (value: string) => {
      titleRef.current = value;
      setTitle(value);
      persistDraft();
      // 冲突未解决前继续编辑只更新本地草稿，等用户选择覆盖 / 重载
      if (statusRef.current === "conflict") return;
      setSaveStatus("dirty");
      setError(null);
      schedule();
    },
    [persistDraft, schedule, setSaveStatus],
  );

  const changeContent = useCallback(
    (value: string) => {
      contentRef.current = value;
      setContent(value);
      persistDraft();
      if (statusRef.current === "conflict") return;
      setSaveStatus("dirty");
      setError(null);
      schedule();
    },
    [persistDraft, schedule, setSaveStatus],
  );

  const applyServerDoc = useCallback(
    (next: ProjectDoc) => {
      if (docIdRef.current !== next.id) return;
      baseRef.current = next.version;
      titleRef.current = next.title;
      contentRef.current = next.content;
      setTitle(next.title);
      setContent(next.content);
      setLastSavedAt(next.updated_at);
      setError(null);
      setSaveStatus("saved");
      clearDocDraft(next.id);
      setPendingDraft(null);
    },
    [setSaveStatus],
  );

  const restoreDraft = useCallback(() => {
    if (!pendingDraft) return;
    titleRef.current = pendingDraft.title;
    contentRef.current = pendingDraft.content;
    setTitle(pendingDraft.title);
    setContent(pendingDraft.content);
    // 以当前服务端版本为基准；若服务端已更新，保存时会进入冲突处理
    baseRef.current = doc?.version ?? baseRef.current;
    setPendingDraft(null);
    setSaveStatus("dirty");
    persistDraft();
    schedule();
  }, [doc?.version, pendingDraft, persistDraft, schedule, setSaveStatus]);

  const discardDraft = useCallback(() => {
    const id = docIdRef.current;
    if (id) clearDocDraft(id);
    setPendingDraft(null);
  }, []);

  const forceOverwrite = useCallback(() => save({ force: true }), [save]);
  const saveVersion = useCallback(() => save({ snapshot: true }), [save]);

  const isDirty =
    status === "dirty" || status === "saving" || status === "conflict" || status === "error";

  return {
    title,
    content,
    status,
    error,
    lastSavedAt,
    pendingDraft,
    isDirty,
    changeTitle,
    changeContent,
    save,
    saveVersion,
    restoreDraft,
    discardDraft,
    applyServerDoc,
    forceOverwrite,
  };
}
