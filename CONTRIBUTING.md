# Contribuer à LIFE

Proposer un exemple minimal sans donnée privée. Indiquer le sens à préserver et le gain mesuré avec le même tokenizer avant et après.

Pour une nouvelle règle, modifier `tools/labels.tsv`, ajouter un cas de test et un contre-exemple, puis [régénérer les statistiques](BENCHMARK.md). Une expression plus courte peut modifier une négation ou une unité. Vérifier les deux explicitement.

Exécuter `node --test test/life.test.cjs`. Tout changement de hook doit aussi tester un refus et le maintien des arguments de routage.
