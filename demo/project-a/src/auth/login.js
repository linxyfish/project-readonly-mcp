export function login(username) {
  if (!username) return { status: 400, message: '请填写用户名' };
  return { status: 200, user: { name: username } };
}
