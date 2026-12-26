export default defineNuxtRouteMiddleware(async () => {
  const { me, refresh } = useAuth()
  if (!me.value) await refresh()
  if (!me.value) return navigateTo('/masuk')
})
