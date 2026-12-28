const JSON_HEADERS = { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" };
const UID_PATTERN = /^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,34}[a-zA-Z0-9])?$/;
const VISIBILITY = { PRIVATE: 1, PROTECTED: 2, PUBLIC: 3, SPACE: 4 };
const STATE = { NORMAL: 1, ARCHIVED: 2 };

function json(value, status = 200) {
  return new Response(JSON.stringify(value), { status, headers: JSON_HEADERS });
}

function absoluteUrl(requestUrl, target) {
  return new URL(target, requestUrl).toString();
}

function error(status, message) {
  return json({ code: status, message }, status);
}

function parseJson(request) {
  return request.json().catch(() => ({}));
}

function hashSegment(input) {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

function randomSlug(length = 24) {
  const alphabet = "abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(length));
  return Array.from(bytes, (byte) => alphabet[byte % alphabet.length]).join("");
}

function userNameForMember(member) {
  return `users/u-${hashSegment(member.id || member.email || member.name || "member")}`;
}

function userFromMember(member) {
  const name = userNameForMember(member);
  const username = name.slice("users/".length);
  const now = new Date().toISOString();
  return {
    name,
    username,
    displayName: member.name || member.email || "Holm member",
    email: member.email || "",
    avatarUrl: member.picture || "",
    description: "",
    role: "USER",
    state: "NORMAL",
    createTime: now,
    updateTime: now,
  };
}

function getMember(env) {
  return env.holm.auth.getMember();
}

function requireMember(env) {
  const member = getMember(env);
  if (!member) throw Object.assign(new Error("Sign in required"), { status: 401 });
  return member;
}

function normalizeVisibility(value) {
  if (typeof value === "string") return VISIBILITY[value] || VISIBILITY.PRIVATE;
  return value || VISIBILITY.PRIVATE;
}

function visibilityName(value) {
  if (typeof value === "string") return value;
  return Object.entries(VISIBILITY).find(([, numeric]) => numeric === value)?.[0] || "PRIVATE";
}

function stateName(value) {
  if (typeof value === "string") return value;
  return Object.entries(STATE).find(([, numeric]) => numeric === value)?.[0] || "NORMAL";
}

function timestamp(iso) {
  return iso || new Date().toISOString();
}

function textSnippet(content) {
  return String(content || "")
    .replace(/[#*_`>\-[\]()!]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 240);
}

function tagsFromContent(content) {
  return [...new Set(Array.from(String(content || "").matchAll(/(^|\s)#([\p{L}\p{N}_/-]+)/gu), (m) => m[2]))];
}

function memoToWire(env, doc, attachments = []) {
  return {
    name: doc.name,
    creator: doc.creator,
    space: doc.space || undefined,
    content: doc.content || "",
    location: doc.location || undefined,
    visibility: visibilityName(doc.visibility),
    state: stateName(doc.state),
    pinned: !!doc.pinned,
    attachments,
    relations: relationsForMemo(env, doc.name),
    reactions: reactionsForMemo(env, doc.name),
    parent: doc.parent || undefined,
    tags: doc.tags || tagsFromContent(doc.content),
    property: {},
    snippet: doc.snippet || textSnippet(doc.content),
    createTime: timestamp(doc.createTime),
    updateTime: timestamp(doc.updateTime),
    commentCount: env.holm.app.ds.count("memos", { parent: doc.name, state: "NORMAL" }),
  };
}

function attachmentToWire(doc) {
  return {
    name: doc.name,
    creator: doc.creator,
    filename: doc.filename,
    type: doc.type || "application/octet-stream",
    externalLink: "",
    motionMedia: doc.motionMedia,
    mediaMetadata: doc.mediaMetadata,
    memo: doc.memo || undefined,
    size: String(doc.size || 0),
    createTime: timestamp(doc.createTime),
  };
}

function canReadMemo(doc, member) {
  const visibility = normalizeVisibility(doc.visibility);
  if (visibility === VISIBILITY.PUBLIC) return true;
  if (!member) return false;
  if (doc.creatorMemberId === member.id) return true;
  if (visibility === VISIBILITY.PROTECTED) return true;
  // SPACE is intentionally fail-closed until the adapter maps Holm groups/spaces.
  return false;
}

function canManageMemo(doc, member) {
  return !!member && doc.creatorMemberId === member.id;
}

function listReadableMemos(env, member) {
  const rows = env.holm.app.ds.find("memos", {}, { limit: 1000 });
  return rows.filter((doc) => canReadMemo(doc, member));
}

function sortMemos(rows, orderBy) {
  const order = String(orderBy || "create_time desc");
  const field = order.includes("update_time") ? "updateTime" : order.includes("name") ? "name" : "createTime";
  const desc = !order.includes(" asc");
  return rows.sort((a, b) => {
    const av = a[field] || "";
    const bv = b[field] || "";
    return desc ? String(bv).localeCompare(String(av)) : String(av).localeCompare(String(bv));
  });
}

function filterMemos(rows, filter) {
  const f = String(filter || "");
  let out = rows;
  if (f.includes("parent == null")) out = out.filter((doc) => !doc.parent);
  const parent = f.match(/parent\s*==\s*"([^"]+)"/);
  if (parent) out = out.filter((doc) => doc.parent === parent[1]);
  const creator = f.match(/creator\s*==\s*"([^"]+)"/);
  if (creator) out = out.filter((doc) => doc.creator === creator[1]);
  const visibility = f.match(/visibility\s*==\s*"([A-Z]+)"/);
  if (visibility) out = out.filter((doc) => visibilityName(doc.visibility) === visibility[1]);
  const content = f.match(/content\.contains\("([^"]*)"\)/);
  if (content) out = out.filter((doc) => String(doc.content || "").toLowerCase().includes(content[1].toLowerCase()));
  const tag = f.match(/tags\.exists\([^,]+,\s*[^=]+==\s*"([^"]+)"\)/);
  if (tag) out = out.filter((doc) => (doc.tags || []).includes(tag[1]));
  return out;
}

function parsePageToken(token) {
  const offset = Number.parseInt(token || "0", 10);
  return Number.isFinite(offset) && offset > 0 ? offset : 0;
}

function pageRows(rows, pageSize, pageToken) {
  const limit = Math.min(Math.max(Number(pageSize) || 50, 1), 1000);
  const offset = parsePageToken(pageToken);
  const selected = rows.slice(offset, offset + limit);
  const next = offset + selected.length < rows.length ? String(offset + selected.length) : "";
  return { selected, next };
}

function getAttachmentDoc(env, name) {
  const uid = String(name || "").replace(/^attachments\//, "");
  if (!UID_PATTERN.test(uid)) return null;
  return env.holm.app.ds.findOne("attachments", { uid });
}

function getMemoDoc(env, name) {
  const uid = String(name || "").replace(/^memos\//, "");
  if (!UID_PATTERN.test(uid)) return null;
  return env.holm.app.ds.findOne("memos", { uid });
}

function attachmentsForMemo(env, memoName) {
  const rows = env.holm.app.ds.find("attachments", { memo: memoName }, { limit: 1000 });
  return rows.map(attachmentToWire);
}

function relationToWire(doc) {
  return {
    memo: { name: doc.memo, snippet: doc.memoSnippet || "" },
    relatedMemo: { name: doc.relatedMemo, snippet: doc.relatedMemoSnippet || "" },
    type: doc.type || "REFERENCE",
  };
}

function relationsForMemo(env, memoName) {
  return env.holm.app.ds.find("memoRelations", { memo: memoName }, { limit: 1000 }).map(relationToWire);
}

function reactionToWire(doc) {
  return {
    name: doc.name,
    creator: doc.creator,
    reactionType: doc.reactionType,
    createTime: timestamp(doc.createTime),
  };
}

function reactionsForMemo(env, memoName) {
  return env.holm.app.ds.find("memoReactions", { memo: memoName }, { limit: 1000 }).map(reactionToWire);
}

function shareToWire(doc) {
  return {
    name: doc.name,
    createTime: timestamp(doc.createTime),
    expireTime: doc.expireTime || undefined,
  };
}

function shareExpired(doc) {
  return doc.expireTime && Date.parse(doc.expireTime) <= Date.now();
}

function getShareDoc(env, nameOrToken) {
  const value = String(nameOrToken || "");
  const token = value.includes("/shares/") ? value.split("/shares/").pop() : value;
  if (!UID_PATTERN.test(token)) return null;
  return env.holm.app.ds.findOne("memoShares", { token });
}

function defaultSpace(member) {
  return {
    name: "spaces/personal",
    title: "Personal",
    description: "Your Holm member notes",
    icon: { value: { case: "emoji", value: "📝" } },
    currentUserRole: member ? "ADMIN" : "ROLE_UNSPECIFIED",
    memberCount: member ? 1 : 0,
  };
}

async function readBodyBytes(request) {
  return new Uint8Array(await request.arrayBuffer());
}

function bytesFromArray(values) {
  return new Uint8Array(Array.isArray(values) ? values : []);
}

function concatBytes(a, b) {
  const out = new Uint8Array(a.length + b.length);
  out.set(a, 0);
  out.set(b, a.length);
  return out;
}

async function route(request, env) {
  const url = new URL(request.url);
  const { pathname } = url;

  if (pathname === "/api/holm/session") {
    const member = getMember(env);
    const returnPath = url.searchParams.get("return") || "/";
    if (!member) return json({ loginUrl: absoluteUrl(request.url, env.holm.auth.getLoginURL(returnPath)) });
    return json({
      user: userFromMember(member),
      accountUrl: absoluteUrl(request.url, env.holm.auth.getAccountURL(returnPath)),
      logoutUrl: absoluteUrl(request.url, env.holm.auth.getLogoutURL()),
    });
  }

  if (pathname === "/api/holm/login") {
    return Response.redirect(absoluteUrl(request.url, env.holm.auth.getLoginURL(url.searchParams.get("return") || "/")), 302);
  }

  if (pathname === "/api/holm/logout") {
    return Response.redirect(absoluteUrl(request.url, env.holm.auth.getLogoutURL()), 303);
  }

  if (pathname === "/api/holm/users:get") {
    const body = await parseJson(request);
    const member = getMember(env);
    if (member && body.name === userNameForMember(member)) return json(userFromMember(member));
    return error(404, "User not found");
  }

  if (pathname === "/api/holm/users:batchGet") {
    const body = await parseJson(request);
    const member = getMember(env);
    const user = member ? userFromMember(member) : null;
    return json({ users: user && (body.names || []).includes(user.name) ? [user] : [], nextPageToken: "" });
  }

  if (pathname === "/api/holm/memos:list") {
    const body = await parseJson(request);
    const member = getMember(env);
    let rows = filterMemos(listReadableMemos(env, member), body.filter);
    rows = sortMemos(rows, body.orderBy);
    const { selected, next } = pageRows(rows, body.pageSize, body.pageToken);
    return json({ memos: selected.map((doc) => memoToWire(env, doc, attachmentsForMemo(env, doc.name))), nextPageToken: next });
  }

  if (pathname === "/api/holm/memos:get") {
    const body = await parseJson(request);
    const member = getMember(env);
    const doc = getMemoDoc(env, body.name);
    if (!doc || !canReadMemo(doc, member)) return error(404, "Memo not found");
    return json(memoToWire(env, doc, attachmentsForMemo(env, doc.name)));
  }

  if (pathname === "/api/holm/memos:create") {
    const member = requireMember(env);
    const body = await parseJson(request);
    const id = UID_PATTERN.test(body.memoId || "") ? body.memoId : crypto.randomUUID().slice(0, 32);
    const memo = body.memo || {};
    const now = new Date().toISOString();
    const doc = {
      id,
      name: `memos/${id}`,
      creatorMemberId: member.id,
      creator: userNameForMember(member),
      content: String(memo.content || ""),
      visibility: normalizeVisibility(memo.visibility),
      state: "NORMAL",
      pinned: false,
      parent: memo.parent || undefined,
      space: memo.space || undefined,
      location: memo.location,
      tags: tagsFromContent(memo.content),
      snippet: textSnippet(memo.content),
      createTime: memo.createTime || now,
      updateTime: memo.updateTime || memo.createTime || now,
    };
    doc.uid = id;
    env.holm.app.ds.insert("memos", doc);
    const attachments = Array.isArray(memo.attachments) ? memo.attachments : [];
    for (const attachment of attachments) {
      const attachmentDoc = getAttachmentDoc(env, attachment.name);
      if (attachmentDoc && attachmentDoc.creatorMemberId === member.id) {
        env.holm.app.ds.update("attachments", { id: attachmentDoc.id }, { $set: { memo: doc.name } });
      }
    }
    return json(memoToWire(env, doc, attachmentsForMemo(env, doc.name)));
  }

  if (pathname === "/api/holm/memos:update") {
    const member = requireMember(env);
    const body = await parseJson(request);
    const memo = body.memo || {};
    const doc = getMemoDoc(env, memo.name);
    if (!doc || !canManageMemo(doc, member)) return error(404, "Memo not found");
    const patch = { updateTime: new Date().toISOString() };
    for (const field of body.updateMask || []) {
      if (field === "content") {
        patch.content = String(memo.content || "");
        patch.tags = tagsFromContent(patch.content);
        patch.snippet = textSnippet(patch.content);
      }
      if (field === "visibility") patch.visibility = normalizeVisibility(memo.visibility);
      if (field === "pinned") patch.pinned = !!memo.pinned;
      if (field === "state") patch.state = memo.state || "NORMAL";
      if (field === "location") patch.location = memo.location;
      if (field === "create_time") patch.createTime = memo.createTime;
    }
    env.holm.app.ds.update("memos", { id: doc.id }, { $set: patch });
    if ((body.updateMask || []).includes("attachments")) {
      const wanted = new Set((memo.attachments || []).map((a) => a.name));
      const existing = env.holm.app.ds.find("attachments", { memo: doc.name }, { limit: 1000 });
      for (const attachment of existing) {
        if (!wanted.has(attachment.name)) env.holm.app.ds.update("attachments", { id: attachment.id }, { $unset: { memo: true } });
      }
      for (const attachment of memo.attachments || []) {
        const attachmentDoc = getAttachmentDoc(env, attachment.name);
        if (attachmentDoc && attachmentDoc.creatorMemberId === member.id) {
          env.holm.app.ds.update("attachments", { id: attachmentDoc.id }, { $set: { memo: doc.name } });
        }
      }
    }
    const updated = { ...doc, ...patch };
    return json(memoToWire(env, updated, attachmentsForMemo(env, updated.name)));
  }

  if (pathname === "/api/holm/memos:delete") {
    const member = requireMember(env);
    const body = await parseJson(request);
    const doc = getMemoDoc(env, body.name);
    if (!doc || !canManageMemo(doc, member)) return error(404, "Memo not found");
    env.holm.app.ds.update("memos", { id: doc.id }, { $set: { state: "ARCHIVED", updateTime: new Date().toISOString() } });
    return json({});
  }

  if (pathname === "/api/holm/memos/attachments:list") {
    const body = await parseJson(request);
    const member = getMember(env);
    const doc = getMemoDoc(env, body.parent);
    if (!doc || !canReadMemo(doc, member)) return error(404, "Memo not found");
    return json({ attachments: attachmentsForMemo(env, doc.name), nextPageToken: "" });
  }

  if (pathname === "/api/holm/memos/attachments:set") {
    const member = requireMember(env);
    const body = await parseJson(request);
    const doc = getMemoDoc(env, body.name);
    if (!doc || !canManageMemo(doc, member)) return error(404, "Memo not found");
    const wanted = new Set((body.attachments || []).map((a) => a.name));
    const existing = env.holm.app.ds.find("attachments", { memo: doc.name }, { limit: 1000 });
    for (const attachment of existing) {
      if (!wanted.has(attachment.name)) env.holm.app.ds.update("attachments", { id: attachment.id }, { $unset: { memo: true } });
    }
    for (const attachment of body.attachments || []) {
      const attachmentDoc = getAttachmentDoc(env, attachment.name);
      if (attachmentDoc && attachmentDoc.creatorMemberId === member.id) {
        env.holm.app.ds.update("attachments", { id: attachmentDoc.id }, { $set: { memo: doc.name } });
      }
    }
    return json({});
  }

  if (pathname === "/api/holm/memos/relations:list") {
    const body = await parseJson(request);
    const member = getMember(env);
    const doc = getMemoDoc(env, body.parent);
    if (!doc || !canReadMemo(doc, member)) return error(404, "Memo not found");
    const rows = relationsForMemo(env, doc.name);
    const { selected, next } = pageRows(rows, body.pageSize, body.pageToken);
    return json({ relations: selected, nextPageToken: next });
  }

  if (pathname === "/api/holm/memos/relations:set") {
    const member = requireMember(env);
    const body = await parseJson(request);
    const doc = getMemoDoc(env, body.name);
    if (!doc || !canManageMemo(doc, member)) return error(404, "Memo not found");
    for (const existing of env.holm.app.ds.find("memoRelations", { memo: doc.name }, { limit: 1000 })) {
      env.holm.app.ds.delete("memoRelations", { id: existing.id });
    }
    for (const relation of body.relations || []) {
      const relatedName = relation.relatedMemo?.name;
      const related = getMemoDoc(env, relatedName);
      if (!related || !canReadMemo(related, member)) continue;
      const id = crypto.randomUUID().slice(0, 32);
      env.holm.app.ds.insert("memoRelations", {
        id,
        memo: doc.name,
        relatedMemo: related.name,
        memoSnippet: textSnippet(doc.content),
        relatedMemoSnippet: textSnippet(related.content),
        type: relation.type || "REFERENCE",
        creatorMemberId: member.id,
        createTime: new Date().toISOString(),
      });
    }
    return json({});
  }

  if (pathname === "/api/holm/memos/reactions:list") {
    const body = await parseJson(request);
    const member = getMember(env);
    const doc = getMemoDoc(env, body.parent);
    if (!doc || !canReadMemo(doc, member)) return error(404, "Memo not found");
    const rows = reactionsForMemo(env, doc.name);
    const { selected, next } = pageRows(rows, body.pageSize, body.pageToken);
    return json({ reactions: selected, nextPageToken: next });
  }

  if (pathname === "/api/holm/memos/reactions:upsert") {
    const member = requireMember(env);
    const body = await parseJson(request);
    const doc = getMemoDoc(env, body.parent);
    if (!doc || !canReadMemo(doc, member)) return error(404, "Memo not found");
    const reactionType = String(body.reaction?.reactionType || "").trim();
    if (!reactionType) return error(400, "Reaction type is required");
    const creator = userNameForMember(member);
    const existing = env.holm.app.ds.findOne("memoReactions", { memo: doc.name, creator, reactionType });
    if (existing) return json(reactionToWire(existing));
    const token = hashSegment(`${doc.name}:${creator}:${reactionType}`);
    const now = new Date().toISOString();
    const reaction = {
      id: token,
      name: `${doc.name}/reactions/${token}`,
      memo: doc.name,
      creatorMemberId: member.id,
      creator,
      reactionType,
      createTime: now,
    };
    env.holm.app.ds.insert("memoReactions", reaction);
    return json(reactionToWire(reaction));
  }

  if (pathname === "/api/holm/memos/reactions:delete") {
    const member = requireMember(env);
    const body = await parseJson(request);
    const docName = String(body.name || "").split("/reactions/")[0];
    const reaction = env.holm.app.ds.findOne("memoReactions", { name: body.name });
    const doc = getMemoDoc(env, docName);
    if (!reaction || !doc || !canReadMemo(doc, member)) return json({});
    if (reaction.creatorMemberId !== member.id && !canManageMemo(doc, member)) return error(403, "Forbidden");
    env.holm.app.ds.delete("memoReactions", { id: reaction.id });
    return json({});
  }

  if (pathname === "/api/holm/memos/shares:list") {
    const member = requireMember(env);
    const body = await parseJson(request);
    const doc = getMemoDoc(env, body.parent);
    if (!doc || !canManageMemo(doc, member)) return error(404, "Memo not found");
    const rows = env.holm.app.ds.find("memoShares", { memo: doc.name }, { limit: 1000 }).filter((share) => !shareExpired(share));
    return json({ memoShares: rows.map(shareToWire) });
  }

  if (pathname === "/api/holm/memos/shares:create") {
    const member = requireMember(env);
    const body = await parseJson(request);
    const doc = getMemoDoc(env, body.parent);
    if (!doc || !canManageMemo(doc, member)) return error(404, "Memo not found");
    const token = randomSlug(24);
    const now = new Date().toISOString();
    const share = {
      id: token,
      token,
      name: `${doc.name}/shares/${token}`,
      memo: doc.name,
      creatorMemberId: member.id,
      createTime: now,
      expireTime: body.memoShare?.expireTime,
    };
    env.holm.app.ds.insert("memoShares", share);
    return json(shareToWire(share));
  }

  if (pathname === "/api/holm/memos/shares:delete") {
    const member = requireMember(env);
    const body = await parseJson(request);
    const share = getShareDoc(env, body.name);
    if (!share) return json({});
    const doc = getMemoDoc(env, share.memo);
    if (!doc || !canManageMemo(doc, member)) return error(404, "Memo not found");
    env.holm.app.ds.delete("memoShares", { id: share.id });
    return json({});
  }

  if (pathname === "/api/holm/memos/shares:get") {
    const body = await parseJson(request);
    const share = getShareDoc(env, body.shareToken);
    if (!share || shareExpired(share)) return error(404, "Shared memo not found");
    const doc = getMemoDoc(env, share.memo);
    if (!doc || stateName(doc.state) === "ARCHIVED") return error(404, "Shared memo not found");
    return json(memoToWire(env, doc, attachmentsForMemo(env, doc.name)));
  }

  if (pathname === "/api/holm/spaces:list") {
    const member = getMember(env);
    return json({ spaces: [defaultSpace(member)], nextPageToken: "" });
  }

  if (pathname === "/api/holm/spaces:get") {
    const member = getMember(env);
    const body = await parseJson(request);
    if (body.name === "spaces/personal") return json(defaultSpace(member));
    return error(404, "Space not found");
  }

  if (pathname === "/api/holm/attachments:list") {
    const member = getMember(env);
    const rows = env.holm.app.ds.find("attachments", {}, { limit: 1000 }).filter((attachment) => {
      if (!attachment.memo) return member && attachment.creatorMemberId === member.id;
      const memo = getMemoDoc(env, attachment.memo);
      return memo && canReadMemo(memo, member);
    });
    return json({ attachments: rows.map(attachmentToWire), nextPageToken: "" });
  }

  if (pathname === "/api/holm/attachments:get") {
    const body = await parseJson(request);
    const member = getMember(env);
    const doc = getAttachmentDoc(env, body.name);
    if (!doc) return error(404, "Attachment not found");
    if (!doc.memo && (!member || doc.creatorMemberId !== member.id)) return error(404, "Attachment not found");
    if (doc.memo) {
      const memo = getMemoDoc(env, doc.memo);
      if (!memo || !canReadMemo(memo, member)) return error(404, "Attachment not found");
    }
    return json(attachmentToWire(doc));
  }

  if (pathname === "/api/holm/attachments:upload") {
    const member = requireMember(env);
    const body = await parseJson(request);
    if (body.upload?.case === "spec") {
      const uploadId = crypto.randomUUID();
      const spec = body.upload.value || {};
      env.holm.app.ds.insert("uploads", {
        uid: uploadId,
        creatorMemberId: member.id,
        filename: spec.filename || "attachment",
        type: spec.type || "application/octet-stream",
        totalSize: Number(body.totalSize || 0),
        key: `tmp/${uploadId}`,
        createTime: new Date().toISOString(),
      });
      env.holm.app.s3.put(`tmp/${uploadId}`, new Uint8Array(), "application/octet-stream");
      return json({ uploadId, committedSize: "0", maxChunkSize: 1048576 });
    }
    const uploadId = body.upload?.value;
    const upload = env.holm.app.ds.findOne("uploads", { uid: uploadId });
    if (!upload || upload.creatorMemberId !== member.id) return error(404, "Upload not found");
    const currentObject = env.holm.app.s3.get(upload.key);
    const current = currentObject?.data ? new Uint8Array(currentObject.data) : new Uint8Array();
    const offset = Number(body.writeOffset || 0);
    if (offset !== current.length) return error(409, "Unexpected upload offset");
    const next = concatBytes(current, bytesFromArray(body.data));
    env.holm.app.s3.put(upload.key, next, upload.type);
    if (!body.finishWrite) return json({ uploadId, committedSize: String(next.length), maxChunkSize: 1048576 });
    const id = crypto.randomUUID().slice(0, 32);
    const key = `attachments/${id}/${upload.filename}`;
    env.holm.app.s3.put(key, next, upload.type);
    const doc = {
      id,
      name: `attachments/${id}`,
      creatorMemberId: member.id,
      creator: userNameForMember(member),
      filename: upload.filename,
      type: upload.type,
      size: next.length,
      key,
      createTime: new Date().toISOString(),
    };
    doc.uid = id;
    env.holm.app.ds.insert("attachments", doc);
    env.holm.app.ds.delete("uploads", { uid: uploadId });
    return json({ uploadId, committedSize: String(next.length), maxChunkSize: 1048576, attachment: attachmentToWire(doc) });
  }

  if (pathname.startsWith("/file/attachments/")) {
    const uid = pathname.slice("/file/attachments/".length).split("/")[0];
    if (!UID_PATTERN.test(uid)) return error(404, "Attachment not found");
    const member = getMember(env);
    const doc = getAttachmentDoc(env, `attachments/${uid}`);
    if (!doc) return error(404, "Attachment not found");
    if (!doc.memo && (!member || doc.creatorMemberId !== member.id)) return error(404, "Attachment not found");
    if (doc.memo) {
      const memo = getMemoDoc(env, doc.memo);
      const share = getShareDoc(env, url.searchParams.get("share_token"));
      const shareCanRead = share && !shareExpired(share) && share.memo === doc.memo;
      if (!memo || (!canReadMemo(memo, member) && !shareCanRead)) return error(404, "Attachment not found");
    }
    const object = env.holm.app.s3.get(doc.key);
    if (!object) return error(404, "Attachment not found");
    return new Response(object.data, {
      headers: {
        "Content-Type": doc.type || "application/octet-stream",
        "Content-Disposition": `inline; filename="${String(doc.filename).replaceAll('"', "")}"`,
        "Cache-Control": "private, no-store",
      },
    });
  }

  return env.holm.web.fetch(request);
}

export default {
  async fetch(request, env) {
    try {
      return await route(request, env);
    } catch (err) {
      const status = err?.status || 500;
      return error(status, err?.message || "Internal server error");
    }
  },
};
