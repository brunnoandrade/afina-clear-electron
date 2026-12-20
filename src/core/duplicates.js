// Quais cópias podem ser removidas: nunca todas as de um mesmo grupo.
function removable(groups, selected) {
  const blocked = new Set()
  for (const group of groups) {
    if (group.files.every((file) => selected.has(file.path))) for (const file of group.files) blocked.add(file.path)
  }
  return new Set([...selected].filter((path) => !blocked.has(path)))
}

const wasted = (group) => group.size * (group.files.length - 1)

module.exports = { removable, wasted }
