![LIFE · Moins de tokens entre agents](assets/life.svg)

<div align="center">

**[Installer](#installer) · [Exemples](#exemples) · [Mesures](#mesures) · [Traduire](#traduire) · [Étoiles](#étoiles)**

`Codex` · `Node.js 20+` · `FR / EN` · `Local` · `v0.1.0`

</div>

# Pourquoi envoyer tout le journal pour deux erreurs ?

LIFE filtre les données avant de déléguer une tâche. L’agent suivant reçoit une consigne courte, les contraintes et les faits sélectionnés. Le plugin fonctionne en local, sans clé API ni appel à un autre modèle.

| 120 → 46 tokens | 3 972 entrées Unicode | 111 règles actives |
| :--- | :--- | :--- |
| [Journal de démonstration](examples/demo.txt) | [Lexique français et anglais](plugins/life/emoji.js) | [Fréquences et coûts](stats.json) |

> **Token savings · Prompt compression · Context engineering**  
> Filter tool output before it reaches the next agent. Keep constraints, skip duplicate lines and inspect the handoff on demand.

## Exemples

**Un refus de connexion.** Sur 12 lignes de journal, deux erreurs distinctes correspondent aux critères. LIFE transmet ce message de 46 tokens.

```text
🎯 Expliquer le refus de connexion.
🔒 Ne pas modifier auth.ts.
📤 Une cause et un test.
📎 "ERROR auth 401 token expired"
📎 "ERROR auth clock skew 72s"
```

<details>
<summary>Voir les 120 tokens de départ et les trois critères</summary>

```text
Objectif de la mission: Expliquer le refus de connexion.
Contraintes à respecter: Ne pas modifier auth.ts.
Résultat attendu: Une cause et un test.
Exiger: auth
Inclure: ERROR
Exclure: health
Données:
INFO  cache ready
DEBUG auth health OK
INFO  worker started
INFO  auth login start
ERROR auth 401 token expired
DEBUG retry scheduled
ERROR auth 401 token expired
ERROR billing 503
INFO  worker stopped
ERROR auth health 503
INFO  cache cleanup
ERROR auth clock skew 72s
```

Les 120 tokens incluent les directives de filtrage. La différence mesure le message envoyé au destinataire. Le calcul exclut les autres coûts de la session.

</details>

**Un atelier de peinture.** Le même principe s’applique aux demandes du quotidien.

| Version | Contenu |
|---|---|
| Avant · 55 tokens | Objectif de la mission: Peindre un chat et un chien.<br>Matériel de peinture à utiliser: gouache et pinceau.<br>Budget disponible en euros: 25.<br>Contraintes à respecter: Ne pas utiliser de solvant.<br>Résultat attendu: 3 étapes. |
| LIFE · 38 tokens | 🎯 Peindre un chat et un chien.<br>🎨 gouache et pinceau.<br>💶 25.<br>🔒 Ne pas utiliser de solvant.<br>📤 3 étapes. |
| Aperçu du journal | 🎯🎨🐈🐕🖌️💶🔒📤 |

Les symboles donnent un aperçu. Une référence locale permet de retrouver le budget et l’interdiction du solvant.

[Animaux](examples/animaux.txt) · [Peinture](examples/quotidien.txt) · [Logique](examples/maths.txt) · [Code](examples/agent.txt) · [Contre-exemple](examples/bref.txt)

## Installer

Il faut Node.js 20 ou plus sur le PATH et une version de Codex prenant en charge les [hooks de plugins](https://developers.openai.com/plugins/build/plugins). Relire [le code du hook](plugins/life/hooks/gate.cjs) et les [règles du journal](#traduire) avant activation.

```sh
codex plugin marketplace add zuce68/life
codex plugin add life@life-tools
```

Ouvrir une nouvelle session Codex. Dans `/hooks`, examiner et approuver les deux hooks de LIFE. Sans cette étape, Codex les ignore. Le plugin ne donne pas l’autorisation de créer des agents.

**Essai sans installation du plugin**

```sh
git clone https://github.com/zuce68/life.git
cd life
node --test test/life.test.cjs
node plugins/life/life.js < examples/demo.txt
```

Sous PowerShell, utiliser `Get-Content -Raw -Encoding utf8 examples/demo.txt | node plugins/life/life.js` dans PowerShell 7. Ouvrir [index.html](index.html) depuis la copie locale pour tester les six exemples et rechercher des emojis hors ligne.

## Comment LIFE filtre

1. **À la source**, le filtre en ligne de commande peut lire les résultats d’un outil avant le premier appel au modèle. Par exemple, `npm test 2>&1 | node plugins/life/life.js "Objectif: Isoler la panne" "Inclure: ERROR"`.
2. **Avant la délégation**, le hook [PreToolUse](https://developers.openai.com/codex/hooks/) traite les messages texte de `spawn_agent`, `send_input`, `send_message` et `followup_task`. À la création, il demande un contexte neuf. Les suivis conservent le contexte déjà reçu par le destinataire.
3. **Dans le message**, LIFE raccourcit les expressions reconnues et filtre uniquement le bloc explicite `Données:`. Les passages inconnus restent lisibles. Un message compact de plus de 2 048 octets, un bloc sans correspondance ou une pièce jointe provoquent un refus du hook.

| Critère avant `Données:` | Logique par ligne |
|---|---|
| `Exiger: auth` ou `∀: auth` | Tous les termes exigés doivent apparaître. |
| `Inclure: ERROR` ou `∃: ERROR` | Au moins un des termes inclus doit apparaître. |
| `Exclure: health` ou `¬: health` | Une occurrence suffit pour écarter la ligne. |

Les critères recherchent des sous-chaînes sans distinction de casse. Les doublons exacts du bloc disparaissent. Quand la fréquence ou l’ordre des répétitions compte, conserver les données sources. LIFE ne détecte pas automatiquement les secrets, les injections ou toutes les nuances d’une consigne.

## Mesures

![Six comparaisons de tokens avant et après LIFE](assets/measure.svg)

| Échantillon d’évaluation | Messages | Avant | Après | Tokens économisés |
|---|---:|---:|---:|---:|
| Consignes de sous-agents VoltAgent | 145 | 1 802 | 1 748 | **3,00 %** |
| Instructions généralistes Dolly | 3 031 | 46 172 | 45 218 | **2,07 %** |
| Journal de démonstration filtré | 1 | 120 | 46 | **61,67 %** |

Le filtrage ciblé donne le plus gros gain dans ces exemples. Les symboles seuls peuvent coûter davantage. `chat` vaut 1 token, 🐈 en vaut 2 avec `o200k_base`.

**Périmètre.** Comptage hors ligne du texte compact. Les appels d’outils, le décodage, les réponses, l’historique évité et les instructions système sont exclus. Les chiffres ne mesurent ni la facture totale ni la qualité des réponses. Les consignes publiques sont des modèles et des exemples, sans conversations privées.

[Reproduire les mesures](BENCHMARK.md) · [Résultats détaillés](stats.json) · [Tests](test/life.test.cjs)

## Traduire

Demander à Codex « Utilise LIFE pour me montrer les échanges en symboles » puis « Traduis les échanges de cette session en français ». Le journal restitue les consignes retenues dans leur langue initiale. Codex peut ensuite les traduire.

| Mode | Ce qui circule |
|---|---|
| Économie par défaut | Le message compact est directement utilisable. Le journal propose une vue entièrement symbolique. |
| Symboles expérimentaux · `LIFE_SYMBOLS=1` dans l’environnement de Codex | Les messages sortants interceptés contiennent uniquement des symboles et une référence Unicode. L’agent doit pouvoir lire la référence locale via la compétence LIFE. Ce détour peut consommer plus de tokens. |

Le journal enregistre en clair les tentatives de délégation filtrées et les réponses finales reçues via `SubagentStop`, sous `$CODEX_HOME/life/messages` ou `~/.codex/life/messages`. Il conserve ces fichiers jusqu’à suppression manuelle. Les réponses peuvent contenir des informations sensibles. Le mode symbolique ne chiffre rien. Les raisonnements internes ne sont pas collectés.

```sh
node plugins/life/book.cjs history SESSION_ID
node plugins/life/book.cjs translate-all SESSION_ID
codex plugin remove life@life-tools
```

Les hooks dépendent de l’hôte et des outils pris en charge. Ils ne contrôlent pas les communications externes ni le texte déjà lu par l’agent parent. La traduction ne rétablit pas les lignes écartées.

## Étoiles

[![Historique des étoiles GitHub de zuce68/life](https://api.star-history.com/svg?repos=zuce68/life&type=Date)](https://www.star-history.com/#zuce68/life&Date)

## Crédits

Créé par [zuce68](https://github.com/zuce68). [Caveman](https://github.com/JuliusBrussee/caveman) a inspiré la présentation des économies de tokens. [Unicode et CLDR](plugins/life/LICENSE-Unicode.txt) fournissent les symboles et leurs noms. Les [sources statistiques](BENCHMARK.md) sont documentées séparément.

<details>
<summary>∀ a ∈ AI_AGENTS</summary>

[Le message qui a précédé LIFE](https://github.com/zuce68/life/blob/c2619101bbfe3b1304ea916bbe6b219e6573c8af/README.md)

</details>
