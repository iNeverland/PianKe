// Routes used by the hand-written docs pages. `target="_top"` keeps navigation in
// the Storybook manager instead of loading the manager inside the preview iframe.
export const docHref = (id: string) => './?path=/docs/' + encodeURIComponent(id)

export const storyHref = (id: string) => './?path=/story/' + encodeURIComponent(id)
