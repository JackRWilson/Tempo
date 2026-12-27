/* Optional account: signing in with Google keeps this plan in step across your devices.
   Without it Tempo works exactly as before and nothing leaves the browser.

   Your data is one row that only you can read (row-level security). Saves carry a version number, so
   two devices never overwrite each other: whoever is second merges (mergeData in store.js) and retries.
   The address and key below are public by design; they only allow signing in.

   The Life Dashboard runs Tempo inside itself. It passes its own signed-in connection as
   window.supabase and sets window.TEMPO_HOSTED, so there is one sign-in for everything. */
const Sync = (() => {
  const URL_ = 'https://vyckrfabtcdlgjzxynpq.supabase.co', KEY = 'sb_publishable_ronigwqrt3Mlmn56K3KIwg_3GzYi1Gd';
  const AUTH = 'tempo.auth', META = 'tempo.sync', EVERY = 60000, WAIT = 1500;
  const hosted = !!window.TEMPO_HOSTED;
  // status: off (signed out) | busy | ok | offline | error
  const state = { hosted, status: 'off', email: '', error: '', since: 0 };
  let client = null, user = null, known = null, timer = 0, running = null, again = false, tries = 0;
  let changed = () => { }, merged = () => { };

  const get = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const put = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) { /* storage full or blocked */ } };
  const set = (status, error = '') => { state.status = status; state.error = error; if (status === 'ok') state.since = Date.now(); changed(); };

  // The library is only downloaded by people who sign in.
  const library = () => window.supabase ? Promise.resolve() : new Promise((done, fail) => {
    const s = document.createElement('script');
    s.src = 'vendor/supabase.js'; s.onload = () => done(); s.onerror = () => { s.remove(); fail(new Error('offline')); };
    document.head.append(s);
  });
  async function connect() {
    if (client) return;
    await library();
    if (client) return;
    client = window.supabase.createClient(URL_, KEY, { auth: { flowType: 'pkce', storageKey: AUTH } });
    client.auth.onAuthStateChange((_, session) => setTimeout(() => identify(session?.user || null)));
    identify((await client.auth.getSession()).data.session?.user || null);
  }

  function identify(next) {
    if (next?.id === user?.id) return;
    user = next; known = null; tries = 0; clearTimeout(timer);
    state.email = user?.email || '';
    if (!user) return set('off');
    // Someone else's plan on this device: put it aside and start from theirs
    const owner = get(META);
    if (owner && owner !== user.id) {
      put(`${STORE_KEY}.${owner}`, JSON.stringify(D));
      const own = get(`${STORE_KEY}.${user.id}`);
      D = realign(own ? withDefaults(JSON.parse(own)) : defaults());
      saveDerived(); merged();
      put(META, user.id);
    }
    run();
  }

  const table = () => client.from('app_data');
  const ok = r => { if (r.error) throw r.error; return r.data; };

  // Takes in the saved copy if it changed since we last looked
  async function pull() {
    const [head] = ok(await table().select('version').eq('app', 'tempo'));
    if (!head) { known = { version: 0, t: {}, r: 0 }; return; }
    if (known && known.version === head.version) return;
    const [row] = ok(await table().select('version,data').eq('app', 'tempo'));
    if (!row) { known = { version: 0, t: {}, r: 0 }; return; }
    const first = get(META) !== user.id;
    if (first && !get('tempo.before-sync')) put('tempo.before-sync', JSON.stringify(D));
    const before = JSON.stringify(D);
    const other = withDefaults(row.data);
    D = mergeData(D, other, first);
    known = { version: row.version, t: other.t, r: other.r || 0 };
    // Once: sets this device had before it first signed in
    if (!get('tempo.rescued')) {
      try { const was = get('tempo.before-sync'); if (was) rescueSets(withDefaults(JSON.parse(was))); } catch (e) { /* unreadable copy */ }
      put('tempo.rescued', '1');
    }
    if (JSON.stringify(D) !== before) { saveDerived(); merged(); }
  }
  async function push() {
    const data = JSON.parse(JSON.stringify(D)), version = known.version + 1;
    const saved = known.version
      ? ok(await table().update({ data, version, updated_at: new Date().toISOString() }).eq('app', 'tempo').eq('version', known.version).select('version'))
      : ok(await table().insert({ app: 'tempo', data, version }).select('version'));
    if (!saved.length) return false; // another device saved first
    known = { version, t: data.t, r: data.r || 0 };
    return true;
  }
  const pending = () => !!user && (!known || isAhead(D, known)) && (D.settings.setup || !!D.r);

  // One at a time. Changes made meanwhile are picked up by another round.
  function run() {
    if (!user || !client) return Promise.resolve();
    if (running) { again = true; return running; }
    clearTimeout(timer);
    const who = user.id;
    running = (async () => {
      if (!known || pending()) set('busy');
      for (let i = 0; i < 5; i++) {
        await pull();
        if (user?.id !== who) return;
        put(META, who);
        if (!pending()) break;
        try { if (await push()) break; } catch (e) { if (e.code !== '23505') throw e; known = null; } // row was created meanwhile
      }
      tries = 0; set('ok');
    })().catch(e => {
      if (user?.id !== who) return;
      const away = !navigator.onLine || /fetch|network|offline|load failed/i.test(e.message || '');
      if (!away) console.warn('Tempo sync:', e.message);
      set(away ? 'offline' : 'error', e.code === 'PGRST205' || e.code === '42P01' ? 'The account storage for Tempo is not set up yet.' : e.message || '');
      timer = setTimeout(run, Math.min(5 * 60000, 5000 * 2 ** tries++));
    }).finally(() => { running = null; if (again) { again = false; run(); } });
    return running;
  }
  const soon = () => { if (user && pending()) { clearTimeout(timer); timer = setTimeout(run, WAIT); } };
  const look = () => { if (user && !document.hidden) run(); };

  return {
    state, run, pending,
    /** onStatus: the state above changed. onMerge: D was replaced by a merge and must be drawn again. */
    start(onStatus, onMerge) {
      changed = onStatus; merged = onMerge;
      onSave.add(soon);
      addEventListener('focus', look); addEventListener('online', look);
      document.addEventListener('visibilitychange', () => document.hidden ? pending() && run() : look());
      setInterval(look, EVERY);
      // Another tab, or the dashboard, saved on this device
      addEventListener('storage', e => {
        if (e.key !== STORE_KEY || !e.newValue) return;
        const other = withDefaults(JSON.parse(e.newValue));
        if (!isAhead(other, D)) return;
        D = mergeData(D, other); saveDerived(); merged();
      });
      if (hosted ? window.supabase : get(AUTH) || new URLSearchParams(location.search).has('code')) connect().catch(() => set('offline'));
    },
    async signIn() {
      await connect();
      const { error } = await client.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + location.pathname, queryParams: { prompt: 'select_account' } } });
      if (error) throw error;
    },
    async signOut() { if (pending()) await run(); await client.auth.signOut({ scope: 'local' }); },
  };
})();
