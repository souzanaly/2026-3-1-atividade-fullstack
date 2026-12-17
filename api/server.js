const crypto = require("node:crypto");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");

const MAX_BODY_BYTES = 16 * 1024;
const MAX_POST_LENGTH = 280;
const MAX_COMMENT_LENGTH = 280;
const TOKEN_LIFETIME_SECONDS = 60 * 60 * 24 * 7;

function hashPassword(password, salt = crypto.randomBytes(16).toString("hex")) {
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

function verifyPassword(password, storedHash) {
  const [salt, expectedHex] = storedHash.split(":");
  const actual = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, "hex");
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
}

function createSeedDatabase() {
  const createdAt = new Date().toISOString();
  const users = [
    { id: "seed-maria", username: "maria", name: "Maria Silva" },
    { id: "seed-carlos", username: "carlos", name: "Carlos Costa" },
    { id: "seed-pedro", username: "pedro", name: "Pedro Lima" },
    { id: "seed-ana", username: "ana", name: "Ana Costa" },
  ].map((user) => ({
    ...user,
    passwordHash: hashPassword("diatinf123"),
    bio: "Estudante da comunidade Infoweb.",
    createdAt,
  }));

  const posts = [
    {
      id: "seed-post-1",
      userId: "seed-maria",
      text: "Acordando com uma ideia incrível para um novo projeto de design. #criatividade",
      createdAt,
    },
    {
      id: "seed-post-2",
      userId: "seed-carlos",
      text: "Alguém mais com problemas no deploy hoje? #devlife",
      createdAt,
    },
    {
      id: "seed-post-3",
      userId: "seed-pedro",
      text: "Começando um novo semestre com muita vontade de aprender!",
      createdAt,
    },
  ];

  return {
    users,
    posts,
    comments: [
      {
        id: "seed-comment-1",
        postId: "seed-post-1",
        userId: "seed-pedro",
        text: "Sensacional, Maria! Quero ver.",
        createdAt,
      },
    ],
    ratings: [
      { postId: "seed-post-1", userId: "seed-carlos", value: 3 },
      { postId: "seed-post-1", userId: "seed-ana", value: 2 },
    ],
  };
}

function readDatabase(filePath) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  if (!fs.existsSync(filePath)) {
    const initialData = createSeedDatabase();
    fs.writeFileSync(filePath, JSON.stringify(initialData, null, 2));
    return initialData;
  }

  const database = JSON.parse(fs.readFileSync(filePath, "utf8"));
  for (const collection of ["users", "posts", "comments", "ratings"]) {
    if (!Array.isArray(database[collection])) {
      throw new Error(`O arquivo de dados está inválido: coleção "${collection}" ausente.`);
    }
  }
  return database;
}

function publicUser(user) {
  const { id, username, name, bio, createdAt } = user;
  return { id, username, name, bio, createdAt };
}

function createToken(userId, secret) {
  const payload = Buffer.from(
    JSON.stringify({ sub: userId, exp: Math.floor(Date.now() / 1000) + TOKEN_LIFETIME_SECONDS }),
  ).toString("base64url");
  const signature = crypto.createHmac("sha256", secret).update(payload).digest("base64url");
  return `${payload}.${signature}`;
}

function getTokenUser(request, database, secret) {
  const authorization = request.headers.authorization || "";
  const match = authorization.match(/^Bearer ([\w.-]+)$/);
  if (!match) return null;

  const [payload, signature] = match[1].split(".");
  if (!payload || !signature) return null;

  const expected = crypto.createHmac("sha256", secret).update(payload).digest();
  let actual;
  try {
    actual = Buffer.from(signature, "base64url");
  } catch {
    return null;
  }
  if (actual.length !== expected.length || !crypto.timingSafeEqual(actual, expected)) return null;

  try {
    const decoded = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (decoded.exp <= Math.floor(Date.now() / 1000)) return null;
    return database.users.find((user) => user.id === decoded.sub) || null;
  } catch {
    return null;
  }
}

function responseJson(response, status, data) {
  response.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
  });
  response.end(JSON.stringify(data));
}

function readJson(request) {
  return new Promise((resolve, reject) => {
    let body = "";
    let size = 0;
    request.on("data", (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(Object.assign(new Error("O corpo da requisição excede 16 KB."), { status: 413 }));
        request.resume();
        return;
      }
      body += chunk;
    });
    request.on("end", () => {
      if (size > MAX_BODY_BYTES) return;
      try {
        const parsed = JSON.parse(body || "{}");
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
          throw new Error("O corpo JSON precisa ser um objeto.");
        }
        resolve(parsed);
      } catch {
        reject(Object.assign(new Error("Envie um objeto JSON válido."), { status: 400 }));
      }
    });
    request.on("error", reject);
  });
}

function createServer(options = {}) {
  const dataFile = options.dataFile || path.join(__dirname, "data.json");
  const staticDir = options.staticDir || path.join(__dirname, "..", "web");
  const secret = options.secret || process.env.SESSION_SECRET || crypto.randomBytes(32).toString("hex");
  const database = readDatabase(dataFile);

  function persist() {
    fs.writeFileSync(dataFile, JSON.stringify(database, null, 2));
  }

  function getPost(id) {
    return database.posts.find((post) => post.id === id);
  }

  function postWithDetails(post, currentUserId) {
    const author = database.users.find((user) => user.id === post.userId);
    const postRatings = database.ratings.filter((rating) => rating.postId === post.id);
    const ratingTotal = postRatings.reduce((sum, rating) => sum + rating.value, 0);
    return {
      ...post,
      author: author ? publicUser(author) : null,
      commentsCount: database.comments.filter((comment) => comment.postId === post.id).length,
      ratingAverage: postRatings.length ? Number((ratingTotal / postRatings.length).toFixed(1)) : 0,
      ratingsCount: postRatings.length,
      myRating: postRatings.find((rating) => rating.userId === currentUserId)?.value || null,
    };
  }

  async function handleApi(request, response, url) {
    const method = request.method;
    const segments = url.pathname.split("/").filter(Boolean).map(decodeURIComponent);
    const currentUser = getTokenUser(request, database, secret);
    const requireUser = () => {
      if (!currentUser) {
        responseJson(response, 401, { error: "Faça login para continuar." });
        return false;
      }
      return true;
    };

    if (method === "GET" && url.pathname === "/api/health") {
      responseJson(response, 200, { status: "ok" });
      return;
    }

    if (method === "POST" && url.pathname === "/api/auth/register") {
      const body = await readJson(request);
      const username = typeof body.username === "string" ? body.username.trim().toLowerCase() : "";
      const name = typeof body.name === "string" ? body.name.trim() : "";
      const password = typeof body.password === "string" ? body.password : "";
      if (!/^[a-z0-9_]{3,24}$/.test(username)) {
        responseJson(response, 400, { error: "O usuário deve ter de 3 a 24 letras, números ou _." });
        return;
      }
      if (name.length < 2 || name.length > 40) {
        responseJson(response, 400, { error: "O nome deve ter entre 2 e 40 caracteres." });
        return;
      }
      if (password.length < 8 || password.length > 128) {
        responseJson(response, 400, { error: "A senha deve ter entre 8 e 128 caracteres." });
        return;
      }
      if (database.users.some((user) => user.username === username)) {
        responseJson(response, 409, { error: "Esse nome de usuário já está em uso." });
        return;
      }

      const user = {
        id: crypto.randomUUID(),
        username,
        name,
        bio: "",
        passwordHash: hashPassword(password),
        createdAt: new Date().toISOString(),
      };
      database.users.push(user);
      persist();
      responseJson(response, 201, { token: createToken(user.id, secret), user: publicUser(user) });
      return;
    }

    if (method === "POST" && url.pathname === "/api/auth/login") {
      const body = await readJson(request);
      const username = typeof body.username === "string" ? body.username.trim().toLowerCase() : "";
      const password = typeof body.password === "string" ? body.password : "";
      const user = database.users.find((candidate) => candidate.username === username);
      if (!user || !verifyPassword(password, user.passwordHash)) {
        responseJson(response, 401, { error: "Usuário ou senha incorretos." });
        return;
      }
      responseJson(response, 200, { token: createToken(user.id, secret), user: publicUser(user) });
      return;
    }

    if (method === "GET" && url.pathname === "/api/auth/me") {
      if (!requireUser()) return;
      responseJson(response, 200, { user: publicUser(currentUser) });
      return;
    }

    if (method === "GET" && segments[1] === "users" && segments.length === 3) {
      const username = segments[2].toLowerCase();
      const user = database.users.find((candidate) => candidate.username === username);
      if (!user) {
        responseJson(response, 404, { error: "Perfil não encontrado." });
        return;
      }
      const userPosts = database.posts.filter((post) => post.userId === user.id);
      responseJson(response, 200, {
        user: publicUser(user),
        postsCount: userPosts.length,
        commentsCount: database.comments.filter((comment) => comment.userId === user.id).length,
      });
      return;
    }

    if (method === "GET" && url.pathname === "/api/posts") {
      const search = (url.searchParams.get("q") || "").trim().toLocaleLowerCase("pt-BR");
      const mine = url.searchParams.get("mine") === "true";
      if (mine && !requireUser()) return;
      const posts = database.posts
        .filter((post) => mine ? post.userId === currentUser.id : !currentUser || post.userId !== currentUser.id)
        .filter((post) => {
          if (!search) return true;
          const author = database.users.find((user) => user.id === post.userId);
          return `${post.text} ${author?.name || ""} ${author?.username || ""}`
            .toLocaleLowerCase("pt-BR")
            .includes(search);
        })
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map((post) => postWithDetails(post, currentUser?.id));
      responseJson(response, 200, { posts });
      return;
    }

    if (method === "GET" && segments[1] === "users" && segments.length === 4 && segments[3] === "posts") {
      const user = database.users.find((candidate) => candidate.username === segments[2].toLowerCase());
      if (!user) {
        responseJson(response, 404, { error: "Perfil não encontrado." });
        return;
      }
      const posts = database.posts
        .filter((post) => post.userId === user.id)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map((post) => postWithDetails(post, currentUser?.id));
      responseJson(response, 200, { posts });
      return;
    }

    if (method === "POST" && url.pathname === "/api/posts") {
      if (!requireUser()) return;
      const body = await readJson(request);
      const text = typeof body.text === "string" ? body.text.trim() : "";
      if (!text || text.length > MAX_POST_LENGTH) {
        responseJson(response, 400, { error: `A publicação deve ter entre 1 e ${MAX_POST_LENGTH} caracteres.` });
        return;
      }
      const post = { id: crypto.randomUUID(), userId: currentUser.id, text, createdAt: new Date().toISOString() };
      database.posts.push(post);
      persist();
      responseJson(response, 201, { post: postWithDetails(post, currentUser.id) });
      return;
    }

    if (method === "GET" && segments[1] === "posts" && segments.length === 4 && segments[3] === "comments") {
      const post = getPost(segments[2]);
      if (!post) {
        responseJson(response, 404, { error: "Publicação não encontrada." });
        return;
      }
      const comments = database.comments
        .filter((comment) => comment.postId === post.id)
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
        .map((comment) => ({
          ...comment,
          author: publicUser(database.users.find((user) => user.id === comment.userId)),
        }));
      responseJson(response, 200, { comments });
      return;
    }

    if (method === "POST" && segments[1] === "posts" && segments.length === 4 && segments[3] === "comments") {
      if (!requireUser()) return;
      const post = getPost(segments[2]);
      if (!post) {
        responseJson(response, 404, { error: "Publicação não encontrada." });
        return;
      }
      const body = await readJson(request);
      const text = typeof body.text === "string" ? body.text.trim() : "";
      if (!text || text.length > MAX_COMMENT_LENGTH) {
        responseJson(response, 400, { error: `O comentário deve ter entre 1 e ${MAX_COMMENT_LENGTH} caracteres.` });
        return;
      }
      const comment = {
        id: crypto.randomUUID(),
        postId: post.id,
        userId: currentUser.id,
        text,
        createdAt: new Date().toISOString(),
      };
      database.comments.push(comment);
      persist();
      responseJson(response, 201, {
        comment: { ...comment, author: publicUser(currentUser) },
      });
      return;
    }

    if (method === "PUT" && segments[1] === "posts" && segments.length === 4 && segments[3] === "rating") {
      if (!requireUser()) return;
      const post = getPost(segments[2]);
      if (!post) {
        responseJson(response, 404, { error: "Publicação não encontrada." });
        return;
      }
      const body = await readJson(request);
      if (![1, 2, 3].includes(body.value)) {
        responseJson(response, 400, { error: "A avaliação deve ser de 1, 2 ou 3 estrelas." });
        return;
      }
      const existing = database.ratings.find(
        (rating) => rating.postId === post.id && rating.userId === currentUser.id,
      );
      if (existing) existing.value = body.value;
      else database.ratings.push({ postId: post.id, userId: currentUser.id, value: body.value });
      persist();
      responseJson(response, 200, { post: postWithDetails(post, currentUser.id) });
      return;
    }

    responseJson(response, 404, { error: "Rota da API não encontrada." });
  }

  return http.createServer(async (request, response) => {
    try {
      const url = new URL(request.url, "http://localhost");
      if (url.pathname.startsWith("/api/")) {
        await handleApi(request, response, url);
        return;
      }

      if (!["GET", "HEAD"].includes(request.method)) {
        responseJson(response, 405, { error: "Método não permitido." });
        return;
      }
      let pathname;
      try {
        pathname = decodeURIComponent(url.pathname);
      } catch {
        responseJson(response, 400, { error: "Caminho inválido." });
        return;
      }
      const requestedPath = path.resolve(staticDir, `.${pathname}`);
      const safePrefix = `${path.resolve(staticDir)}${path.sep}`;
      const filePath = requestedPath.startsWith(safePrefix) ? requestedPath : path.join(staticDir, "index.html");
      const resolvedFile = fs.existsSync(filePath) && fs.statSync(filePath).isFile()
        ? filePath
        : path.join(staticDir, "index.html");
      const contentTypes = {
        ".css": "text/css; charset=utf-8",
        ".html": "text/html; charset=utf-8",
        ".js": "text/javascript; charset=utf-8",
        ".svg": "image/svg+xml",
      };
      response.writeHead(200, {
        "content-type": contentTypes[path.extname(resolvedFile)] || "application/octet-stream",
        "cache-control": "no-cache",
      });
      if (request.method === "HEAD") response.end();
      else fs.createReadStream(resolvedFile).pipe(response);
    } catch (error) {
      const status = Number.isInteger(error.status) ? error.status : 500;
      if (status === 500) console.error("Erro ao processar requisição:", error);
      if (!response.headersSent) responseJson(response, status, { error: status === 500 ? "Erro interno do servidor." : error.message });
      else response.destroy(error);
    }
  });
}

if (require.main === module) {
  const port = Number(process.env.PORT) || 3000;
  createServer().listen(port, () => {
    console.log(`Diatinf X disponível em http://localhost:${port}`);
  });
}

module.exports = { createServer };
