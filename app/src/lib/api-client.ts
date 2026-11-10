export interface AppUser {
  id: string;
  email: string;
  user_metadata: Record<string, unknown>;
  created_at?: string;
  last_sign_in_at?: string | null;
}
export interface AppSession {
  access_token: string;
  refresh_token: string;
  expires_at: number;
  expires_in: number;
  token_type: "bearer";
  user: AppUser;
}
type ApiError = { message: string; code?: string | undefined; details?: string | null; hint?: string | null };
type Result<T> = { data: T | null; error: ApiError | null; count?: number | null };
type AuthEvent = "SIGNED_IN" | "SIGNED_OUT" | "TOKEN_REFRESHED" | "USER_UPDATED" | "INITIAL_SESSION";
type AuthListener = (event: AuthEvent, session: AppSession | null) => void;

// Single-URL deployment: the API is always served by the same server as this app,
// so requests go to the page's own origin. No separate backend URL to configure.
const API_URL = "/api/v1";
/** Production never pre-fills the sign-in form. */
export const demoCredentials: { identifier: string; password: string } | null = null;
const SESSION_KEY = "autoparts_pos_session";
const listeners = new Set<AuthListener>();
let session: AppSession | null = readSession();
let refreshPromise: Promise<AppSession | null> | null = null;

function readSession(): AppSession | null {
  try { return JSON.parse(localStorage.getItem(SESSION_KEY) ?? "null") as AppSession | null; } catch { return null; }
}
function saveSession(next: AppSession | null, event: AuthEvent) {
  session = next;
  if (next) localStorage.setItem(SESSION_KEY, JSON.stringify(next)); else localStorage.removeItem(SESSION_KEY);
  listeners.forEach((listener) => listener(event, next));
}
function apiError(value: unknown, fallback = "Request failed"): ApiError {
  if (value && typeof value === "object") {
    const row = value as Record<string, unknown>;
    return { message: String(row["message"] ?? row["error_description"] ?? row["error"] ?? fallback), code: row["code"] ? String(row["code"]) : undefined, details: row["details"] ? String(row["details"]) : null, hint: row["hint"] ? String(row["hint"]) : null };
  }
  return { message: fallback };
}
async function refreshSession(): Promise<AppSession | null> {
  if (!session?.refresh_token) return null;
  if (refreshPromise) return refreshPromise;
  refreshPromise = fetch(`${API_URL}/auth/refresh`, { credentials: "same-origin", method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ refresh_token: session.refresh_token }) })
    .then(async (res) => {
      if (!res.ok) { saveSession(null, "SIGNED_OUT"); return null; }
      const next = await res.json() as AppSession;
      saveSession(next, "TOKEN_REFRESHED");
      return next;
    }).finally(() => { refreshPromise = null; });
  return refreshPromise;
}
async function request(path: string, init: RequestInit = {}, retry = true): Promise<Response> {
  if (session && session.expires_at <= Math.floor(Date.now() / 1000) + 20) await refreshSession();
  const headers = new Headers(init.headers);
  if (!headers.has("Content-Type") && init.body) headers.set("Content-Type", "application/json");
  if (session?.access_token) {
    headers.set("Authorization", `Bearer ${session.access_token}`);
    // Fallback for hosts (cPanel/Passenger, LiteSpeed) that strip the Authorization header.
    headers.set("X-Access-Token", session.access_token);
  }
  const response = await fetch(`${API_URL}${path}`, { ...init, headers, credentials: "same-origin" });
  if (response.status === 401 && session?.refresh_token) {
    if (retry && await refreshSession()) {
      const again = await request(path, init, false);
      // Still rejected with a fresh token: the session is unusable, sign out once
      // instead of refreshing forever (the old login loop).
      if (again.status === 401) saveSession(null, "SIGNED_OUT");
      return again;
    }
  }
  return response;
}
async function parse<T>(response: Response): Promise<Result<T>> {
  const body = response.status === 204 ? null : await response.json().catch(() => null);
  if (!response.ok) return { data: null, error: apiError(body, response.statusText) };
  const range = response.headers.get("Content-Range");
  const count = range?.includes("/") ? Number(range.split("/").pop()) : null;
  return { data: body as T, error: null, count: Number.isFinite(count) ? count : null };
}

class QueryBuilder<T = any> implements PromiseLike<Result<T>> {
  private method = "GET";
  private params = new URLSearchParams();
  private body: unknown;
  private headers: Record<string,string> = {};
  constructor(private tableName: string) {}
  select(columns = "*", options?: { count?: string; head?: boolean }) { this.params.set("select", columns); if (options?.count) this.headers["Prefer"] = `count=${options.count}`; if (options?.head) this.method="HEAD"; return this; }
  insert(values: unknown) { this.method="POST"; this.body=values; return this; }
  update(values: unknown) { this.method="PATCH"; this.body=values; return this; }
  upsert(values: unknown, options?: { onConflict?: string }) { this.method="POST"; this.body=values; this.headers["Prefer"]="resolution=merge-duplicates,return=representation"; if(options?.onConflict)this.params.set("on_conflict",options.onConflict); return this; }
  delete() { this.method="DELETE"; return this; }
  eq(column:string,value:unknown){return this.filter(column,"eq",value)} neq(column:string,value:unknown){return this.filter(column,"neq",value)}
  gt(column:string,value:unknown){return this.filter(column,"gt",value)} gte(column:string,value:unknown){return this.filter(column,"gte",value)}
  lt(column:string,value:unknown){return this.filter(column,"lt",value)} lte(column:string,value:unknown){return this.filter(column,"lte",value)}
  like(column:string,value:string){return this.filter(column,"like",value)} ilike(column:string,value:string){return this.filter(column,"ilike",value)}
  is(column:string,value:unknown){this.params.append(column,`is.${value===null?"null":String(value)}`);return this}
  in(column:string,values:unknown[]){this.params.append(column,`in.(${values.map(String).join(",")})`);return this}
  or(expression:string){this.params.append("or",`(${expression})`);return this}
  order(column:string,options?:{ascending?:boolean;nullsFirst?:boolean}){const mod=options?.ascending===false?"desc":"asc";this.params.set("order",`${column}.${mod}${options?.nullsFirst===true?".nullsfirst":options?.nullsFirst===false?".nullslast":""}`);return this}
  limit(value:number){this.params.set("limit",String(value));return this}
  range(from:number,to:number){this.headers["Range"]=`${from}-${to}`;return this}
  single(){this.headers["Accept"]="application/vnd.app.object+json";return this as unknown as QueryBuilder<any>}
  maybeSingle(){this.headers["Accept"]="application/vnd.app.object+json";this.headers["X-Allow-Empty"]="true";return this as unknown as QueryBuilder<any>}
  private filter(column:string,op:string,value:unknown){this.params.append(column,`${op}.${String(value)}`);return this}
  async execute():Promise<Result<T>>{
    if ((this.method==="POST"||this.method==="PATCH") && !this.headers["Prefer"]) this.headers["Prefer"]="return=representation";
    const q=this.params.toString();
    const init: RequestInit = { method:this.method, headers:this.headers };
    if (this.body !== undefined) init.body = JSON.stringify(this.body);
    const response=await request(`/data/${encodeURIComponent(this.tableName)}${q?`?${q}`:""}`,init);
    if((response.status===404||response.status===406)&&this.headers["X-Allow-Empty"]){return {data:null,error:null}}
    return parse<T>(response);
  }
  then<TResult1 = Result<T>, TResult2 = never>(onfulfilled?: ((value: Result<T>) => TResult1 | PromiseLike<TResult1>) | null,onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null){return this.execute().then(onfulfilled,onrejected)}
}

async function authCall<T>(path:string,body?:unknown,method="POST"):Promise<Result<T>>{
  try { const init: RequestInit = { method }; if(body!==undefined)init.body=JSON.stringify(body); return parse<T>(await request(`/auth${path}`,init)); }
  catch(error){return {data:null,error:apiError(error)}}
}

export const api = {
  from<T=any>(table:string){return new QueryBuilder<T>(table)},
  async rpc<T=unknown>(name:string,args:Record<string,unknown>={}){try{return parse<T>(await request(`/actions/${encodeURIComponent(name)}`,{method:"POST",body:JSON.stringify(args)}))}catch(error){return {data:null,error:apiError(error)} as Result<T>}},
  auth: {
    async signInWithPassword(credentials:{email:string;password:string}){const result=await authCall<AppSession>("/login",credentials);if(result.data){saveSession(result.data,"SIGNED_IN");return {data:{session:result.data,user:result.data.user},error:null}}return {data:{session:null,user:null},error:result.error}},
    async getSession(){return {data:{session},error:null}},
    async getUser(){if(!session)return {data:{user:null},error:null};const result=await authCall<AppUser>("/me",undefined,"GET");return {data:{user:result.data},error:result.error}},
    async signOut(){if(session)await authCall("/logout",{refresh_token:session.refresh_token});saveSession(null,"SIGNED_OUT");return {error:null}},
    async updateUser(values:{password?:string;email?:string;data?:Record<string,unknown>}){const result=await authCall<AppUser>("/me",values,"PUT");if(result.data&&session){saveSession({...session,user:result.data},"USER_UPDATED")}return result},
    async resetPasswordForEmail(_email:string,_options?:{redirectTo?:string}):Promise<Result<null>>{return {data:null,error:null}},
    onAuthStateChange(listener:AuthListener){listeners.add(listener);queueMicrotask(()=>listener("INITIAL_SESSION",session));return {data:{subscription:{unsubscribe:()=>listeners.delete(listener)}}}},
  },
};
