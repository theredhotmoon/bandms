import { computed } from 'vue'
import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'
import { fetchCommentSwitch } from '@/api/comments'
import { updateModule } from '@/api/website-modules'
import { useAuth } from './useAuth'

export const COMMENT_SWITCH_KEY = ['comment-switch'] as const
const COMMENTS_MODULE = 'comments'

/**
 * The site-wide switch for news comments — the `comments` website module,
 * ANDed with each post's own flag on the server (App\Support\CommentSwitch).
 *
 * `enabled` is true while loading or after a failed read: the post editor
 * hides its "allow comments" box when this is false, and a network blip must
 * not make that box vanish. Flipping goes through the module toggle, so the
 * Website modules page and the Comments page are one setting.
 */
export function useCommentSwitch() {
  const { token } = useAuth()
  const queryClient = useQueryClient()

  const query = useQuery({
    queryKey: COMMENT_SWITCH_KEY,
    queryFn: () => fetchCommentSwitch(token.value!),
    enabled: () => token.value !== null,
  })

  const enabled = computed(() => query.data.value?.enabled !== false)

  const set = useMutation({
    mutationFn: (on: boolean) => updateModule(token.value!, COMMENTS_MODULE, on),
    onSuccess: (_, on) => {
      queryClient.setQueryData(COMMENT_SWITCH_KEY, { enabled: on })
      queryClient.invalidateQueries({ queryKey: ['website-modules'] })
    },
  })

  return { query, enabled, set }
}
