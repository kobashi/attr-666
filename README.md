# 属性666

6枚の属性から、キャラの文章とイラストを作るWebアプリです。

動いているもの: [属性666](https://dove-solar-pepper-kind.grok.me/)

この開発を講義の単元として扱う教材は [docs/vibe-coding.md](docs/vibe-coding.md) です。予習、授業中の作業、復習と成果物、評価、Muse から Grok Build への引き継ぎ、題材を入れ替える枠まで書いてあります。後半のテコ入れが、システムの知識から語彙のドメイン知識へ寄っていった過程は、同じ文書の「テコ入れはドメインの知識に寄る」に例があります。生成結果をディレクションするときに引く知識の一覧は、付録 [docs/direction-domain.md](docs/direction-domain.md) です。ファッション、イラスト、ことば、キャラクター、文章表現、サブカルチャーに分けてあり、アプリのカード分類ではありません。

## 必要な環境変数

値はこのリポジトリに含まれていません。各自の環境に設定してください。

- `XAI_API_KEY` 文章と画像の生成
- `DATABASE_URL` ログインと利用回数
- `BETTER_AUTH_SECRET` ログインの署名

## 開発

```bash
npm install
npm run dev
```

ライセンスは MIT です。
