---
"effected-jsonapi": patch
---

Fix `included` dropping linkage: a resource reached through several include paths is now sent with the relationships of every copy, not only its first, so each included resource stays identified by linkage.
