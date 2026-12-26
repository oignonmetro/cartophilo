#!/bin/sh
# Publie des entrées du glossaire de Marx : version incrémentée, commit, push.
# Usage : publier.sh "message" fichier...
set -e
cd "$(dirname "$0")/../../.."
msg="$1"; shift
# Les retouches de l'utilisateur doivent avoir survécu aux réécritures (script commun aux deux glossaires).
python -I .claude/skills/glossaire/retouches.py $(printf '%s\n' "$@" | grep 'units/g-.*\.yaml$') || { echo "retouches de l'utilisateur perdues : publication refusée"; exit 1; }
# Ne tirer que s'il y a du neuf : l'autostash bousculerait le travail en cours d'une autre session.
git fetch -q
[ "$(git rev-list --count HEAD..@{u})" = 0 ] || git pull -q --rebase --autostash
f=content/courses/marx/course.yaml
v=$(grep -m1 '^version:' $f | awk '{print $2}')
sed -i "s/^version: $v\$/version: $((v+1))/" $f
npm run -s content:check 2>&1 | grep -q "Contenu valide" || { echo "content:check en échec"; exit 1; }
# Seuls ces fichiers entrent dans le commit, même si une autre session en a indexé.
git add "$f" "$@"
git commit -q -m "$msg (version $((v+1)))

Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>" -- "$f" "$@"
git push -q
git log --oneline -1
