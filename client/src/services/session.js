// Access credentials only live in memory. The browser manages the HttpOnly cookie.
export function createSession(api) {
  let current = null
  let listener
  let pending
  let generation = 0
  const publish = value => {
    current = value
    listener?.(value)
  }

  function refresh() {
    if (pending) return pending
    const started = generation
    const rotate = async () => {
      if (generation !== started) throw Error('Session changed')
      const { data } = await api.post('/auth/refresh', {}, { publicRequest: true, timeout: 12000 })
      if (generation !== started) throw Error('Session changed')
      if (current && data.user.id !== current.user.id) throw Error('Account changed')
      publish(data)
      return data
    }
    // Serialize cookie rotations across tabs when Web Locks are available.
    pending = (navigator.locks ? navigator.locks.request('mockmate-refresh', rotate) : rotate())
      .catch(error => {
        if (started === generation) publish(null)
        throw error
      }).finally(() => { pending = null })
    return pending
  }

  api.interceptors.request.use(config => {
    if (current && !config.publicRequest) {
      config.headers.Authorization = 'Bearer ' + current.token
      config.accountId = current.user.id
      config.generation = generation
    }
    return config
  }, undefined, { synchronous: true })

  api.interceptors.response.use(response => response, async error => {
    const config = error.config
    if (error.response?.status !== 401 || !current || !config || config.retried ||
        config.generation !== generation || config.publicRequest) throw error
    if (config.headers.Authorization === 'Bearer ' + current.token) await refresh()
    if (!current || current.user.id !== config.accountId || config.generation !== generation) throw error
    return api.request({ ...config, retried: true })
  })

  return {
    subscribe(callback) {
      listener = callback
      return () => { listener = null }
    },
    refresh,
    login(token, user) {
      generation++
      publish({ token, user })
    },
    async logout() {
      const token = current?.token
      generation++
      publish(null)
      await pending?.catch(() => {})
      await api.post('/auth/logout', {}, { publicRequest: true, timeout: 12000,
        headers: token ? { Authorization: 'Bearer ' + token } : {} })
    },
  }
}
