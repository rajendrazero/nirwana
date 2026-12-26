export default defineEventHandler((event) => defineApi(event, () => resendVerificationEmail(event)))
