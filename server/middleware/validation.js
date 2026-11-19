export const validate = (schema) => (req, res, next) => {
  const result = schema.safeParse(req.body);
  if (!result.success) return res.status(400).json({ error: result.error.issues.map(issue => `${issue.path.join('.')}: ${issue.message}`).join('; ') });
  req.body = result.data;
  next();
};
