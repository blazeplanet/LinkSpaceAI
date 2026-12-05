// node_modules/deepspace/dist/schema.js
var SYSTEM_ASSIGNED_COLUMNS = /* @__PURE__ */ new Set(["email", "name", "imageUrl", "role"]);
var SYSTEM_MAINTAINED_COLUMNS = /* @__PURE__ */ new Set(["createdAt", "lastSeenAt"]);
var SYSTEM_MANAGED_COLUMNS = /* @__PURE__ */ new Set([
  ...SYSTEM_ASSIGNED_COLUMNS,
  ...SYSTEM_MAINTAINED_COLUMNS
]);
var USERS_COLUMNS = [
  { name: "email", storage: "text", interpretation: "plain" },
  { name: "name", storage: "text", interpretation: "plain" },
  { name: "imageUrl", storage: "text", interpretation: "plain" },
  { name: "role", storage: "text", interpretation: "plain" },
  { name: "createdAt", storage: "text", interpretation: { kind: "datetime" } },
  { name: "lastSeenAt", storage: "text", interpretation: { kind: "datetime" } }
];
var BASE_USERS_SCHEMA = {
  name: "users",
  columns: [...USERS_COLUMNS],
  permissions: {
    "*": { read: "own", create: false, update: false, delete: false },
    admin: { read: true, create: false, update: true, delete: true }
  }
};

// src/schemas/users-schema.ts
var usersSchema = {
  name: "users",
  columns: [...USERS_COLUMNS],
  permissions: {
    viewer: { read: "own", create: false, update: "own", delete: false },
    member: { read: "own", create: false, update: "own", delete: false },
    admin: { read: true, create: false, update: true, delete: true }
  }
};

// src/schemas/admin-schema.ts
var settingsSchema = {
  name: "settings",
  columns: [
    { name: "key", storage: "text", interpretation: "plain" },
    { name: "value", storage: "text", interpretation: "plain" }
  ],
  permissions: {
    viewer: { read: false, create: false, update: false, delete: false },
    member: { read: false, create: false, update: false, delete: false },
    admin: { read: true, create: true, update: true, delete: true }
  }
};

// src/schemas.ts
var schemas = [
  usersSchema,
  settingsSchema
];
export {
  schemas
};
