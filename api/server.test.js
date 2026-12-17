const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");
const { createServer } = require("./server");

test("API supports registration, posts, comments, ratings, search, and public profiles", async (t) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "diatinf-x-"));
  const server = createServer({
    dataFile: path.join(directory, "data.json"),
    secret: "test-secret",
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(async () => {
    await new Promise((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
    fs.rmSync(directory, { recursive: true, force: true });
  });

  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  async function request(url, { method = "GET", token, body } = {}) {
    const response = await fetch(`${baseUrl}${url}`, {
      method,
      headers: {
        ...(body ? { "content-type": "application/json" } : {}),
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    return { status: response.status, data: await response.json() };
  }

  const demoLogin = await request("/api/auth/login", {
    method: "POST",
    body: { username: "maria", password: "diatinf123" },
  });
  assert.equal(demoLogin.status, 200);
  assert.equal((await request("/api/auth/me", { token: demoLogin.data.token })).data.user.username, "maria");

  const frontend = await fetch(`${baseUrl}/`);
  assert.equal(frontend.status, 200);
  assert.match(await frontend.text(), /Diatinf X/);

  const registration = await request("/api/auth/register", {
    method: "POST",
    body: { username: "test_user", name: "Test User", password: "password123" },
  });
  assert.equal(registration.status, 201);
  const { token, user } = registration.data;

  const unauthorizedPost = await request("/api/posts", {
    method: "POST",
    body: { text: "Uma publicação sem login" },
  });
  assert.equal(unauthorizedPost.status, 401);

  const createdPost = await request("/api/posts", {
    method: "POST",
    token,
    body: { text: "Aprendendo REST e JavaScript" },
  });
  assert.equal(createdPost.status, 201);
  const postId = createdPost.data.post.id;

  const comment = await request(`/api/posts/${postId}/comments`, {
    method: "POST",
    token,
    body: { text: "Bom trabalho!" },
  });
  assert.equal(comment.status, 201);
  assert.equal(comment.data.comment.author.username, user.username);

  const rating = await request(`/api/posts/${postId}/rating`, {
    method: "PUT",
    token,
    body: { value: 3 },
  });
  assert.equal(rating.status, 200);
  assert.equal(rating.data.post.ratingAverage, 3);

  const search = await request("/api/posts?q=rest");
  assert.equal(search.status, 200);
  assert.equal(search.data.posts.length, 1);
  assert.equal(search.data.posts[0].commentsCount, 1);

  const signedInSearch = await request("/api/posts?q=rest", { token });
  assert.equal(signedInSearch.data.posts.length, 0);

  const invalidRating = await request(`/api/posts/${postId}/rating`, {
    method: "PUT",
    token,
    body: { value: 5 },
  });
  assert.equal(invalidRating.status, 400);

  const ownPosts = await request("/api/posts?mine=true", { token });
  assert.equal(ownPosts.data.posts.length, 1);

  const profile = await request(`/api/users/${user.username}`);
  assert.equal(profile.status, 200);
  assert.equal(profile.data.postsCount, 1);
});
