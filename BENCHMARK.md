# Reproduire les mesures de LIFE

Node.js 20+, Python 3.10+ et un environnement Python dédié suffisent. Le plugin ne charge aucun tokenizer en cours d’utilisation.

## Sources

- [VoltAgent, révision bb1ae62](https://github.com/VoltAgent/awesome-claude-code-subagents/tree/bb1ae62123a2025aa66124393cca74157f5e15ac), sous [licence MIT](https://github.com/VoltAgent/awesome-claude-code-subagents/blob/bb1ae62123a2025aa66124393cca74157f5e15ac/LICENSE). Les 658 extraits proviennent des listes « When invoked » et des champs « query » des fiches de sous-agents. Ce sont des modèles de consignes.
- [Databricks Dolly 15k](https://huggingface.co/datasets/databricks/databricks-dolly-15k), Databricks, [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/). Seul le champ instruction des 15 011 lignes sert aux calculs. Le dépôt ne redistribue pas le corpus. SHA-256 du JSONL utilisé `2df9083338b4abd6bceb5635764dab5d833b393b55759dffb0959b6fcbf794ec`.
- [Emoji 18.0](https://www.unicode.org/Public/18.0.0/emoji/emoji-test.txt) et [CLDR](https://github.com/unicode-org/cldr/tree/a08ef0b1fb92a1347b63ebeebc4e12f26ab1cdb4), sous [Unicode License v3](plugins/life/LICENSE-Unicode.txt). Le lexique contient les formes pleinement qualifiées et les composants. Certaines plateformes ne savent pas encore les afficher.

## Commandes depuis la racine

```sh
python -m pip install -r tools/requirements.txt
git clone https://github.com/VoltAgent/awesome-claude-code-subagents.git .cache/agents
git -C .cache/agents checkout bb1ae62123a2025aa66124393cca74157f5e15ac
curl -L https://huggingface.co/datasets/databricks/databricks-dolly-15k/resolve/main/databricks-dolly-15k.jsonl -o .cache/dolly.jsonl
python tools/emoji.py .cache .cache/dolly.jsonl
python tools/stats.py .cache/agents .cache/dolly.jsonl
node --test test/life.test.cjs
```

Ces scripts régénèrent `emoji.js`, `library.js` et `stats.json`. Le premier lancement télécharge le vocabulaire o200k_base. Aucun corpus n’est transmis au tokenizer distant, le comptage s’effectue sur la machine.

## Méthode et limites

1. Le reste de la division du SHA-256 par 5 détermine les ensembles. Un reste nul réserve l’élément à l’évaluation. La clé est le chemin de la fiche VoltAgent ou le texte de la consigne Dolly. Deux lignes Dolly du lot d’évaluation sont hors du périmètre des messages courts.
2. Sur les 12 491 exemples de calibration, le script recense les trigrammes fréquents et les occurrences des [règles proposées manuellement](tools/labels.tsv). La sélection vérifie les coûts isolés ainsi que cinq suffixes de contrôle et les préfixes observés. Les titres explicites, la ponctuation et les symboles peuvent entrer sans fréquence minimale. Les autres préfixes exigent trois observations. Les règles internes exigent cinq observations et un gain cumulé positif. Les fréquences nulles sont publiées.
3. Chaque entrée Unicode fournit le symbole, les libellés français et anglais, le groupe, les trois coûts isolés puis une fréquence anglaise sur Dolly en calibration, pour les séquences de un à cinq mots. Un nom ambigu peut désigner plusieurs concepts. Le coût d’un symbole dépend aussi de son voisinage.
4. Le convertisseur JavaScript réel traite les exemples retenus. Le calcul est `100 × (1 − somme après / somme avant)`. Parmi les 145 consignes VoltAgent, 54 ont raccourci. Parmi les 3 031 instructions Dolly, 402 ont raccourci. Les autres sont restées au même coût. Les sondes artificielles `controlled` testent la couverture des préfixes séparément. Les six exemples français et anglais sont illustratifs.
5. Les corpus ont été explorés pour proposer les règles avant le découpage. Ce test interne ne constitue donc pas une validation indépendante. Il reste à évaluer la conservation du sens et la réussite des tâches sur des conversations réelles. Un préfixe ambigu peut changer la consigne. Encadrer les extraits littéraux avec des blocs de code.

Pour recalibrer localement, ajouter en troisième argument de `tools/stats.py` un fichier JSONL contenant un champ texte `message`. Les occurrences locales des règles sont comptées dans `local`. Ne pas publier de données privées ou de statistiques confidentielles.
