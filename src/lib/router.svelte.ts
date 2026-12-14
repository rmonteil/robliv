/** Routeur minimal par hash : #/ , #/ajouter , #/livre/<id> , #/reglages */
const read = () => location.hash.replace(/^#/, '') || '/'

export const route = $state({ path: read() })

addEventListener('hashchange', () => {
  route.path = read()
  scrollTo(0, 0)
})

export function go(path: string): void {
  location.hash = path
}
