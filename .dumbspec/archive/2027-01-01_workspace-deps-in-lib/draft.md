/dumbspec 
Я попробовал накатить наш плагин в другой инстанс и обнаружил такую проблему

```
✓ Lockfile passes supply-chain policies (verified 3d ago)
Progress: resolved 0, reused 1, downloaded 0, added 0
Update available! 11.28.5 → 12.31.0.
Changelog: https://pnpm.io/v/12.31.0
To update, run: Invoke-WebRequest https://get.pnpm.io/install.ps1 -UseBasicParsing | Invoke-Expression
Progress: resolved 2, reused 2, downloaded 0, added 0
… 1 more lines
[ERR_PNPM_WORKSPACE_PKG_NOT_FOUND] In : "@apkawa/image-editor@workspace:*" is in the dependencies but no package named "@apkawa/image-editor" is present in the workspace
This error happened while installing the dependencies of @apkawa/dsh-attach-editor@0.1.0
Packages found in the workspace: dsh-profile-desktop
[WARN] GET https://registry.npmjs.org/@deepseek-ai%2Fdsh-home-paths error (UND_ERR_DESTROYED). Will retry in 10 seconds. 2 retries left.
```

Я думаю надо доработать сборку чтобы в lib попадали и пакеты из воркспейса
