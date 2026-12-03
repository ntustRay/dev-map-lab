"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ZodError } from "zod";
import { signOutMember } from "../auth/actions";
import {
  type CloudSnapshot,
  readCloudSnapshot,
  readDisplayName,
  saveCloudSnapshot,
  saveDisplayName,
} from "../auth/cloud";
import { getAuthConfiguration } from "../auth/config";
import { authErrorMessage, MemberOperationError } from "../auth/errors";
import type { Member } from "../auth/identity";
import { useAuth } from "../auth/state";
import { GuestImportError, getDatabase } from "../storage/database";
import { downloadText, useWorkspace } from "../storage/workspace";
import { Icon } from "./icons";
import { AuthForms } from "./member-auth-forms";

function message(error: unknown): string {
  if (error instanceof GuestImportError) return error.message;
  return error instanceof ZodError
    ? (error.issues[0]?.message ?? "請檢查輸入內容。")
    : authErrorMessage(error);
}

export function AccountPanel() {
  const member = useAuth((state) => state.member);
  const error = useAuth((state) => state.error);
  const config = getAuthConfiguration();
  return (
    <div className="page account-page">
      <h1>帳號與學習資料</h1>
      <p className="intro-copy">登入後即可管理個人筆記、學習進度與雲端備份。</p>
      {config.status !== "ready" ? (
        <div className="account-card">
          <h2>會員功能尚未啟用</h2>
          <p>{config.reason}</p>
          <p>
            現有筆記與進度保存在這個瀏覽器。設定完成後，可選擇將訪客資料匯入自己的帳號。
          </p>
          <div className="mc-toolbar account-actions">
            <Link className="mc-button button primary" href="/">
              繼續本機學習
            </Link>
            <a
              className="mc-button button secondary"
              href="https://github.com/ntustRay/dev-map-lab/blob/main/docs/MEMBERSHIP.md"
              target="_blank"
              rel="noreferrer"
            >
              會員服務設定指南
            </a>
          </div>
        </div>
      ) : member ? (
        <MemberAccount key={member.id} member={member} />
      ) : (
        <>
          <div className="account-layout">
            {/* The shared panel keeps its form step while it checks the session. */}
            <AuthForms />
            <aside className="account-info" aria-labelledby="storage-guide">
              <h2 id="storage-guide">我的資料存在哪裡？</h2>
              <dl className="storage-guide">
                <div className="storage-stop">
                  <dt>
                    <Icon name="monitor" />
                    訪客空間
                  </dt>
                  <dd>
                    筆記與進度保存在這個瀏覽器。登入後，可以選擇把訪客資料匯入帳號。
                  </dd>
                </div>
                <div className="storage-stop">
                  <dt>
                    <Icon name="member" />
                    會員空間
                  </dt>
                  <dd>
                    每個帳號都有獨立的本機資料。登出後會回到訪客空間，會員筆記也會從畫面收起。
                  </dd>
                </div>
                <div className="storage-stop">
                  <dt>
                    <Icon name="upload" />
                    雲端備份
                  </dt>
                  <dd>
                    由你決定何時備份。若雲端已有資料，先與本機資料合併，再上傳。
                  </dd>
                </div>
              </dl>
            </aside>
          </div>
          {error ? (
            <p className="inline-error" role="alert">
              {error}
            </p>
          ) : null}
        </>
      )}
    </div>
  );
}

function MemberAccount({ member }: { member: Member }) {
  const [busy, setBusy] = useState(false);
  const [displayName, setDisplayName] = useState(member.displayName);
  const [cloud, setCloud] = useState<CloudSnapshot | null>(null);
  const [checked, setChecked] = useState(false);
  const [merged, setMerged] = useState(false);
  const [revision, setRevision] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [guestCount, setGuestCount] = useState({
    notes: 0,
    attempts: 0,
    drafts: 0,
  });
  const [allowGuestImport, setAllowGuestImport] = useState(false);
  const ready = useWorkspace((state) => state.ready);
  const pendingWrites = useWorkspace((state) => state.pendingWrites);
  function isCurrent() {
    return (
      useAuth.getState().member?.id === member.id &&
      useWorkspace.getState().scope.startsWith("member-") &&
      useWorkspace.getState().ready
    );
  }
  useEffect(() => {
    let active = true;
    void Promise.all([readDisplayName(member.id), readCloudSnapshot(member.id)])
      .then(([name, snapshot]) => {
        if (!active) return;
        if (name !== null) setDisplayName(name);
        setCloud(snapshot);
        setRevision(snapshot?.revision ?? 0);
        setMerged(snapshot === null);
        setChecked(true);
      })
      .catch((cause) => {
        if (active) setError(message(cause));
      });
    void getDatabase("guest")
      .backup()
      .then((backup) => {
        if (active)
          setGuestCount({
            notes: backup.notes.length,
            attempts: backup.attempts.length,
            drafts: backup.drafts.length,
          });
      })
      .catch(() => {
        if (active) setError("無法讀取訪客資料，請先從訪客空間匯出檔案備份。");
      });
    return () => {
      active = false;
    };
  }, [member.id]);
  async function operate(work: () => Promise<void>) {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      if (!isCurrent())
        throw new MemberOperationError("帳號資料正在切換，請稍後重試。");
      await work();
    } catch (cause) {
      if (isCurrent()) setError(message(cause));
    } finally {
      if (isCurrent()) setBusy(false);
    }
  }
  async function mergeCloud() {
    if (useWorkspace.getState().error)
      throw new MemberOperationError(
        "本機儲存有錯誤，請先從「我的筆記」匯出備份，再重新整理後合併。",
      );
    const latest = await readCloudSnapshot(member.id);
    if (!isCurrent()) return;
    if (latest) await useWorkspace.getState().importBackup(latest.payload);
    if (!isCurrent()) return;
    setCloud(latest);
    setRevision(latest?.revision ?? 0);
    setMerged(true);
    setChecked(true);
    setNotice(
      latest
        ? "已合併雲端資料；相同 ID 保留更新時間較新的版本。"
        : "目前沒有雲端備份，可以建立第一份備份。",
    );
  }
  async function upload() {
    if (!checked || !merged)
      throw new MemberOperationError("請先讀取並合併雲端資料。");
    const backup = await useWorkspace.getState().exportBackup();
    try {
      const receipt = await saveCloudSnapshot(member.id, revision, backup);
      if (!isCurrent()) return;
      setRevision(receipt.revision);
      setCloud({
        user_id: member.id,
        revision: receipt.revision,
        payload: backup,
        updated_at: receipt.savedAt,
      });
      setNotice("已建立雲端備份。之後新增的本機資料，需要再次備份。");
    } catch (cause) {
      if (isCurrent()) setMerged(false);
      throw cause;
    }
  }
  return (
    <>
      <div className="member-summary">
        <div>
          <span className="mc-badge type-label">已登入</span>
          <strong>{member.email ?? "會員帳號"}</strong>
          <p>目前顯示的是這個帳號的本機學習資料。</p>
        </div>
        <button
          className="mc-button button secondary"
          type="button"
          onClick={() => {
            void signOutMember().catch((cause) => setError(message(cause)));
          }}
        >
          登出此裝置
        </button>
      </div>
      {notice ? (
        <p className="inline-notice" role="status">
          {notice}
        </p>
      ) : null}
      {error ? (
        <p className="inline-error" role="alert">
          {error}
        </p>
      ) : null}
      <div className="member-sections">
        <section className="account-card">
          <h2>顯示名稱</h2>
          <form
            className="account-form"
            onSubmit={(event) => {
              event.preventDefault();
              void operate(async () => {
                await saveDisplayName(member.id, displayName);
                if (isCurrent()) setNotice("顯示名稱已儲存。");
              });
            }}
          >
            <label>
              顯示名稱
              <input
                className="mc-field text-input"
                autoComplete="nickname"
                maxLength={80}
                value={displayName}
                disabled={busy || !checked}
                onChange={(event) => setDisplayName(event.target.value)}
              />
            </label>
            <button
              className="mc-button button secondary"
              type="submit"
              disabled={busy || !checked || !ready}
            >
              儲存名稱
            </button>
          </form>
        </section>
        <section className="account-card">
          <h2>雲端備份</h2>
          <p>
            {!checked
              ? "尚未讀取雲端狀態。"
              : cloud
                ? `目前雲端版本 ${revision}，包含 ${cloud.payload.notes.length} 則筆記、${cloud.payload.attempts.length} 次作答。`
                : "還沒有雲端備份。"}
          </p>
          <p className="field-help">
            採手動備份，每份上限 5
            MB。已有備份時，先讀取並合併，再上傳本機資料。合併時相同 ID
            保留更新時間較新的版本。
          </p>
          <div className="mc-toolbar account-actions">
            <button
              className="mc-button button secondary"
              type="button"
              disabled={busy || !ready || pendingWrites > 0}
              onClick={() => void operate(mergeCloud)}
            >
              <Icon name="download" />
              讀取雲端並合併
            </button>
            <button
              className="mc-button button primary"
              type="button"
              disabled={
                busy || !ready || pendingWrites > 0 || !checked || !merged
              }
              onClick={() => void operate(upload)}
            >
              <Icon name="upload" />
              備份到雲端
            </button>
          </div>
          {checked && cloud && !merged ? (
            <p className="field-help">
              先合併既有備份，避免用這個裝置的舊資料覆蓋雲端版本。
            </p>
          ) : null}
        </section>
        <section className="account-card">
          <h2>訪客資料</h2>
          <p>
            這個瀏覽器的訪客空間有 {guestCount.notes} 則筆記、
            {guestCount.attempts} 次作答與 {guestCount.drafts} 份程式草稿。
          </p>
          <p className="field-help">
            匯入後保留訪客原始資料。整頁筆記衝突會合併本文；程式草稿衝突保留會員版本，訪客版本仍可匯出。
          </p>
          <label className="guest-consent">
            <input
              type="checkbox"
              checked={allowGuestImport}
              disabled={busy}
              onChange={(event) => setAllowGuestImport(event.target.checked)}
            />
            我確認將這個瀏覽器的訪客資料加入 {member.email ?? "目前帳號"}。
          </label>
          <div className="mc-toolbar account-actions">
            <button
              className="mc-button button secondary"
              type="button"
              disabled={
                busy || !ready || !allowGuestImport || pendingWrites > 0
              }
              onClick={() =>
                void operate(async () => {
                  if (useWorkspace.getState().error)
                    throw new MemberOperationError(
                      "本機儲存有錯誤，請先匯出會員備份，再重新整理後匯入訪客資料。",
                    );
                  const result = await useWorkspace.getState().importGuest();
                  if (isCurrent()) {
                    setNotice(
                      `已處理 ${result.notes} 則訪客筆記；${result.draftConflicts} 份草稿與 ${result.attemptConflicts} 次作答衝突保留在訪客空間。尚未上傳雲端。`,
                    );
                    setAllowGuestImport(false);
                  }
                })
              }
            >
              匯入訪客資料
            </button>
            <button
              className="text-button"
              type="button"
              disabled={busy}
              onClick={() =>
                void operate(async () => {
                  const backup = await getDatabase("guest").backup();
                  if (isCurrent())
                    downloadText(
                      "dev-map-lab-guest-backup.json",
                      JSON.stringify(backup, null, 2),
                      "application/json",
                    );
                })
              }
            >
              匯出訪客備份
            </button>
          </div>
        </section>
      </div>
    </>
  );
}
