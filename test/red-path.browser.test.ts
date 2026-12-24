Deno.test("temporary: a failing shard turns the browser check red", () => {
  throw new Error("temporary red-path proof")
})
