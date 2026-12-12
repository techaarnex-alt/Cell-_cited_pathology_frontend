import React, { useLayoutEffect, useRef, useState } from 'react';
import { login, logout } from '../../session';

export default function SessionLock({ user, resume }) {
  const dialog = useRef(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  useLayoutEffect(() => {
    const node = dialog.current;
    node.showModal();
    return () => node.close();
  }, []);
  async function unlock(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const password = form.elements.password.value;
    form.reset();
    setBusy(true);
    try {
      const result = await login(user.username, password, user.id);
      resume(result.user);
    } catch (err) {
      setMessage(err.message);
      setBusy(false);
    }
  }
  return <dialog ref={dialog} aria-labelledby="lock-title" onCancel={e => e.preventDefault()}
    className="m-auto w-[min(420px,92vw)] rounded-2xl border-0 bg-white p-7 text-slate-900 shadow-xl backdrop:bg-slate-950">
    <form onSubmit={unlock} className="grid gap-4">
      <h2 id="lock-title" className="text-xl font-semibold">Workspace locked</h2>
      <p>Sign in as <strong>{user.username}</strong> to continue. Your unsaved work is still open in this tab.</p>
      <input required autoFocus name="password" type="password" autoComplete="current-password"
        aria-label="Password" placeholder="Password" className="rounded-lg border p-3" />
      {message && <p role="alert" className="text-red-700">{message}</p>}
      <button disabled={busy} className="rounded-lg bg-blue-600 p-3 text-white">Resume work</button>
      <button type="button" disabled={busy} onClick={() => {
        if (window.confirm('Discard unsaved work and sign out of this browser?')) {
          logout().catch(err => setMessage(err.message));
        }
      }}>Discard work and sign out</button>
    </form>
  </dialog>;
}
