// @ts-nocheck
import { glossFor } from "../lib/portrait-gloss";
export function bootAttrGame() {
  if (window.__ATTR_GAME_BOOTED && document.querySelector("#hand .slot")) return;
  window.__ATTR_GAME_BOOTED = true;

var DATA_OMOTE = [
  ["性格", "甘えん坊、天然、小悪魔、腹黒、毒舌、優等生、照れ隠し、人見知り、無口、泣き虫、勝気、マイペース、ママ、不器用、中二病、あざとい、ぶりっ子、ヘタレ、ポンコツ、生意気、サバサバ、おっとり、ミステリアス、サイコパス、残念美人、苦労人、不憫、オカン、ツッコミ、ボケ、ダウナー系、電波系、不思議ちゃん、戦闘狂、脳天気、慎重、猪突、几帳面、ぐうたら、石頭、素直、世話焼き、無愛想、ぶっきらぼう、天邪鬼、対抗心、お人好し、熱血、理詰め、感情派、正直、嘘つき、ネガティブ、完璧主義、大雑把"],
  ["デレ", "ツンデレ、クーデレ、ヤンデレ、ダンデレ、ヒメデレ、ウザデレ、ガチデレ、ハジデレ、無感情、素直クール、ツンギレ"],
  ["拗らせ・恋", "メンヘラ、依存体質、独占欲、嫉妬深い、ドS、ドM、構ってちゃん、承認欲求、自己否定、拗らせ、奥手、肉食、草食、片想い、両想い、修羅場、遠距離、初恋、失恋、熱愛"],
  ["ギャップ・弱点", "方向音痴、メシマズ、運動音痴、朝寝坊、機械音痴、怖がり、下戸、隠れ天才、隠れ強者、虫嫌い、高所恐怖、閉所恐怖、乗り物酔い、カナヅチ、雨男、晴れ男、花粉症、寒がり、暑がり"],
  ["得意・技能", "料理上手、語学、運転、交渉、暗記、裁縫、機械に強い、応急"],
  ["オーラ・主義", "カリスマ、儚げ、爽やか、圧強め、モブ顔、余裕、不穏、自由、規律、合理、理想、現実、義理、効率厨、ロマン、野心、平穏、傲慢、強欲、憤怒、怠惰、暴食、色欲"],
  ["オタク略語", "スパダリ、オラオラ系、俺様、チョロイン、負けヒロイン、当て馬、噛ませ犬、強キャラ、人たらし、ハイスペ、サークラ、チャラ男、塩顔、醤油顔、ソース顔、やれやれ系、鈍感系、激重感情、バブみ、TS、最強、イケおじ、おもしれー女、擬人化"],
  ["ネットミーム", "ガチ勢、エンジョイ勢、限界社畜、自宅警備員、こどおじ、バ美肉、豆腐メンタル、鋼メンタル、脳筋、ラッキースケベ、フラグ建築士、死亡フラグ、情弱、レスバ強者、意識高い系、パリピ、ドジっ子、陰キャ、陽キャ、コミュ障、KY、ネタ枠、真面目枠、お荷物、エース、ムードメーカー、黒歴史"],
  ["オタク趣味", "コスプレイヤー、絵師、シナリオライター、ボカロP、音ゲーマー、格ゲーマー、TRPG勢、考察勢、コレクター、限界オタク、同人作家、夢女子、腐女子、配信者、VTuber、ボドゲ、謎解き、脱出ゲーム"],
  ["日常の趣味", "読書、園芸、釣り、写真趣味、観劇、手芸、天文、楽器趣味"],
  ["日常・体質", "寝言、寝相、収集癖、散財、節約、ど忘れ、独り言、終電組、日向ぼっこ、猫飼い、左利き、両利き、怪力、俊足、軟体、美声、音痴、大食い、小食、不眠、冷え性、ペンだこ、高体温、低体温"],
  ["髪", "黒髪、銀髪、金髪、赤髪、青髪、ピンク髪、ツインテール、ポニーテール、ショートヘア、アホ毛、マッシュ、ウルフ、ボブ、お団子、ハーフアップ、おさげ、編み込み、おろし髪、乱れ髪、ロング、三つ編み、くせ毛、ストレート、茶髪、緑髪、紫髪、白髪、橙髪、灰髪、虹色髪、黒赤、金黒、地毛、姫カット、ぱっつん、縦ロール、サイドテール、ツインお団子、触角、インナーカラー、メッシュ、グラデ髪、ごま塩、片目隠れ、メカクレ"],
  ["目", "糸目、猫目、赤目、金眼、碧眼、虚ろ目、二重、一重、切れ長、うる目、ハイライトオフ、しいたけ目、ハート目、ぐるぐる目、十字瞳、四白眼、逆三白眼、蛇瞳、竜瞳、山羊瞳、狼瞳、狐瞳、鳥瞳、魚瞳、夜目、鮫瞳"],
  ["顔・表情", "泣きぼくろ、八重歯、ギザ歯、三白眼、ジト目、たれ目、つり目、オッドアイ、そばかす、泣き顔、えくぼ、涙袋、麻呂眉、太眉、犬歯、照れ顔、拗ね顔、ガチ顔、作り笑い、死に際、高笑い、嘲笑、ドヤ顔"],
  ["体格・肌", "長身、小柄、スレンダー、筋肉質、ぽっちゃり、色白、褐色、日焼け、猫背、童顔、巨乳、貧乳、微乳、普乳、グラマー、華奢、豊満、細身、がっしり、脚長、透明感、ほくろ、日焼け跡、頬染め、傷あと、噛み跡、骨細、骨太、淫紋"],
  ["フェチ", "鎖骨、指、手首、太もも、耳、声、横顔、後ろ姿、匂い、うなじ、手の甲、姿勢、歩き、座り、笑い方、考え顔、寝顔、口元、肩線、目線、毛先、つむじ、瞳色、まつげ、口角、喉、耳裏、背筋、背骨、肩甲骨、膝、足首、ふくらはぎ、爪、喉仏、血管、腹筋、胸板、肩幅、二の腕、腰骨、くるぶし、笑いジワ、腕まくり、前髪下ろし、濡れシャツ、スーツ眼鏡、体格差、身長差、種族差、萌え声、ギャップ萌え、無自覚、寝落ち、顎クイ、壁ドン、床ドン、袖クル、バックハグ、かき上げ、くびれ、反り腰、美脚、素足"],
  ["仕草", "腕組み、ウインク、舌出し、照れ笑い、上目遣い、流し目、頭ぽんぽん、袖掴み、耳かけ、ふくれっ面、赤面、てへぺろ、もじもじ、見返り、足組み"],
  ["界隈系", "地雷系、量産型、病みかわ、清楚、ギャル、ボーイッシュ、男装、女装、和ゴス、サイバー、甘ロリ、黒ギャル、原宿系、ゆめかわ、Y2K、デコラ、森ガール、サブカル系、水色界隈、天使界隈、平成ギャル、姫ギャル"],
  ["パンク・ストリート", "パンク、ロック系、V系、バンギャ、グランジ、ライダース、スタッズ、安全ピン、ダメージデニム、モヒカン、ストリート系、スケーター、B系、古着系、テックウェア、スカジャン、オーバーサイズ、キャップ、厚底、ギャル男"],
  ["きれいめ・モード", "モード系、韓国系、コンサバ、フェミニン、トラッド、フレカジ、アメカジ、ノームコア、プレッピー、全身黒"],
  ["メイク・飾り", "タトゥー、軟骨ピアス、黒リップ、黒ネイル、地雷メイク、囲み目、つけま、カラコン、フェイスシール、シルバーアクセ、舌ピ、スプリットタン"],
  ["衣装の記号", "眼鏡、銀縁眼鏡、制服、ゴスロリ、ロリータ、クラロリ、姫ロリ、和ロリ、黒ロリ、白ロリ、パンクロリ、カジュアルロリ、ミリロリ、セーラー服、白衣、和服、軍服、チャイナドレス、猫耳、眼帯、ニーハイ、ニーソ、オーバーニー、絶対領域、ガーター、へそ出し、オフショル、パーカー、ジャージ、エプロン、首輪、フード、萌え袖、ミニスカ、黒タイツ、フリル、生足、縦セタ、ソックスガーター"],
  ["制服・運動着", "学ラン、ブレザー、体操着、道着、袴、カーディガン、ベスト、赤リボン、スク水、競泳、ブルマ、チア、水着、ビキニ、ラッシュガード、パレオ、ゴーグル"],
  ["特別な服", "ドレス、ウェディング、着物、浴衣、スーツ、戦闘服、舞台衣装、旅装束、礼服、普段着、白シャツ、黒ワンピ、喪服、白コート、黒コート、白軍服、黒礼服、ナース、バニー、キャットスーツ、レオタード、戦闘メイド、修道騎士、拘束衣、浴衣ドレス、袴スカート、着物コート、足袋ブーツ、簪、紋付、羽織、仕込み杖、魔法少女衣装、ヒーローコスチューム、戦隊スーツ、仮面ヒーロー、変身ヒロイン、魔法騎士、アイドル衣装、プラグスーツ、パワードスーツ、魔女ローブ、パイロットスーツ"],
  ["民族衣装", "漢服、韓服、アオザイ、サリー、レヘンガ、クルタ、キルト、ディアンドル、ポンチョ、サラファン、カフタン、ダシキ、ケバヤ、デール、琉装、甚平、作務衣、唐装"],
  ["着こなし", "袖カバー、片袖出し、裾出し、前結び、腰巻き、インナー見せ、肩掛け、着崩し"],
  ["象徴の装い", "応援団服、ハチマキ、法被、タスキ、男役、娘役、特攻服、長ラン、白線、サラシ、着流し、ピンストライプ、中折れ帽"],
  ["小物・装備", "リボン、カチューシャ、ヘアピン、チョーカー、帽子、手袋、ヘッドホン、懐中時計、お守り、生徒手帳、ピアス、伊達眼鏡、マフラー、扇子、カメラ、ギター、文庫本、ティアラ、王冠、花冠、魔女帽子、ベレー、角飾り、髪飾り、鈴、真珠、鎖、護符、呼び鈴、長手袋、指抜き、革手袋、レース手袋、アームカバー、手甲、腕輪、血判、網タイツ、アンクレット、脚甲、編み上げ靴、忍び足、原付、バンダナ、シュシュ、ヘアバンド、ヘアクリップ、イヤリング、ネックレス、ブローチ、バングル、ブレスレット、ミサンガ"],
  ["オタク道具", "痛バ、痛車、缶バッジ、アクスタ、アクキー、うちわ、ラバスト、ぬい、チェキ、トレカ、ブロマイド、推しタオル、タペストリー"],
  ["足元", "ブーツ、ローファー、スニーカー、下駄、草履、ハイヒール、サイハイ、ルーズソックス、裸足、足袋"],
  ["武器", "日本刀、木刀、西洋剣、魔剣、弓、槍、杖、銃、鞭、盾"],
  ["声", "アニメ声、ハスキー、少年声、少女声、小声、早口、棒読み、名調子、低音ボイス、カワボ、イケボ、囁き声、寝起き声、掠れ声、戦闘ボイス"],
  ["口調", "猫語尾、ですわ口調、ボクっ娘、俺っ娘、である口調、ござる、古語、敬語、タメ口、のだ、のじゃ口調、なんJ語、廓言葉、筆談、お嬢様口調、翻訳調、スラング、専門用語、軍事口調、赤ちゃん語、片言"],
  ["一人称・呼び方", "わらわ、拙者、我輩、ワイ、余、朕、わたくし、あたし、あたい、うち、オイラ、おいどん、わし、わっち、あちき、麿、小生、それがし、オレっち、おら、本官、当方、呼び捨て、さん付け、くん付け、ちゃん付け、様付け、あだ名、コードネーム、二つ名、君付け、フルネーム、仮名、称号、無銘"],
  ["方言", "関西弁、広島弁、京ことば、博多弁、東北訛り、北海道弁、津軽弁、秋田弁、仙台弁、江戸弁、名古屋弁、河内弁、岡山弁、土佐弁、熊本弁、薩摩弁、うちなーぐち、エセ関西弁"],
  ["関係", "幼馴染、許嫁、ライバル、先輩、後輩、同級生、妹、姉、お嬢様、主従、義妹、義姉、義弟、義兄、親友、悪友、相棒、恩人、同居人、保護者、監視役、腐れ縁、番、バディ、婚約者、偽装結婚、仮面夫婦、元カレ、元カノ、飼い主、師匠、弟子、養子、ケンカップル、両片想い、疑似家族、同期、孤立、推し、ガチ恋、百合、薔薇"],
  ["相棒", "連れ猫、連れ犬、使い鳥、小竜、手乗り獣"],
  ["家族", "母親、父親、娘、息子、祖母、祖父、叔父、叔母、シスコン、ブラコン、マザコン、ファザコン"],
  ["年齢・性別", "年齢詐欺、年上、年下、JK、JD、社畜、不老、年齢不詳、おとこの娘、オネエ、中性、男装麗人"],
  ["生活圏", "実家暮らし、一人暮らし、学生寮、シェアハウス、社宅、間借り、車中暮らし、寺暮らし"],
  ["生い立ち・動機", "孤児、没落貴族、元エース、箱入り、天涯孤独、叩き上げ、田舎者、帰国子女、元不良、御曹司、下剋上、庇護欲、居場所探し、借金持ち、世界征服、平穏志向、恩返し、最強厨"],
  ["物語の核", "記憶喪失、転生、覚醒、闇落ち、復讐、封印、契約、宿命、主人公補正、光堕ち、曇らせ、メリバ、双子、二重人格、前世、未来人、時間ループ、呪われ体質、契約者、眷属、守護霊、分身"],
  ["物語の役", "主人公、ヒロイン、悪役、黒幕、脇役、狂言回し、死亡枠、悪役令嬢、断罪、婚約破棄、モブ令嬢、正ヒロイン、侯爵令嬢、王子、王女、モブ"],
  ["学校", "転校生、隣の席、生徒会、風紀委員、帰宅部、委員長、図書委員、保健委員、部長、副部長、マネージャー、応援団長、留年生、編入生、主席、生徒会長、補習、浪人"],
  ["学びの場", "美大、高専、専門学校、通信制、留学生、定時制、工業高校、看護学生"],
  ["部活", "軽音部、文芸部、美術部、科学部、料理部、新聞部、演劇部、オカルト部、漫研、吹部、野球部、サッカー部、バスケ部、テニス部、剣道部、水泳部、陸上部、空手部"],
  ["競技", "棋士、ボクサー、クライマー、バレエ、レーサー、スキーヤー、サーファー、アーチェリー"],
  ["職業", "教師、ウェイトレス、OL、秘書、女騎士、看護師、警察官、料理人、カフェ店員、警備員、消防士、美容師、プログラマー、パティシエ、バリスタ、獣医、大工、葬儀屋、農家、ハッカー、喫茶店主、書店員、花屋、パン職人、看板娘、コンビニ店員、定食屋、屋台店主、配達員、執事、医者、上司、同僚、社長、新入社員、弁護士、公務員、営業、教授、博士、研究者、講師"],
  ["創作・バンド", "声優、漫画家、脚本家、小説家、作曲家、演出家、編集者、設定考証、ボーカル、ギタリスト、ベーシスト、ドラマー、鍵盤、歌い手、アーティスト、画家"],
  ["裏稼業・不良", "記者、用心棒、密偵、古本屋、骨董商、司書、バーテンダー、夜警、裏稼業、マフィア、極道、暴力団、殺し屋、怪盗、詐欺師、ギャンブラー、ヤンキー、スケバン、番長、ホスト"],
  ["定番の職", "アイドル、センター、地下アイドル、研修生、ペンライト、担当カラー、魔法使い、騎士、忍者、メイド、巫女、探偵、暗殺者、錬金術師、退魔師、陰陽師、祓魔師、占い師、賞金稼ぎ、情報屋、鍛冶屋、薬師、召喚士、吟遊詩人、呪術師"],
  ["バトル職", "剣士、魔槍、双剣、弓兵、拳法家、盗賊、重騎士、魔法剣士、支援職、タンク、リーダー、切り込み役、盾役、回復役、斥候、知恵袋、荷物持ち、受付嬢、新人"],
  ["歴史・時代", "新選組、戦国武将、平安貴族、くノ一、海賊、ヴァイキング、ファラオ、遊牧民、剣闘士、飛脚、武士、浪人、町娘、舞妓、神主、修験者、座頭、茶人、浮世絵師、女武者、侠客、道士、仙人、キョンシー、江湖、掌門、ハイカラ、丸眼鏡、モダンガール、モダンボーイ、ステッキ、クラシカル、流れ者、ガンマン、保安官、ならず者"],
  ["ファンタジー", "勇者、魔王、賢者、僧侶、ヒーラー、冒険者、魔獣、暗黒騎士、聖騎士、ネクロマンサー、ドルイド、四天王、モブ、ラスボス、隠者、異世界転生、チートスキル、無双、スローライフ、パーティー追放、ハーレム、成り上がり、回帰"],
  ["種族", "エルフ、吸血鬼、悪魔、天使、妖狐、人魚、竜、幽霊、魔女、スライム、ダークエルフ、サキュバス、インキュバス、堕天使、人狼、ラミア、アルラウネ、半魔、死神、ゾンビ、ケンタウロス、ハーピー、デュラハン、メデューサ、ゴーレム、キメラ、グール、宇宙人、獣人、猫又、ドワーフ、オーク、ゴブリン、竜人、リザードマン、オーガ、妖精、フェアリー、ニンフ、ピクシー"],
  ["人外パーツ", "獣脚、鳥脚、四足、触手、鉤爪、毒牙、エラ、水かき、ヒレ耳、背びれ、尾びれ、エルフ耳、縦瞳孔、横長瞳孔、黒白目、重瞳、一本角、巻き角、折れ角、甲殻、羽毛、毛皮、虫翅、九尾、双頭、首なし、のっぺらぼう、青肌、緑肌、発光器官、異形頭、単眼、多腕、複眼、角っ娘、継ぎ接ぎ、メカバレ、犬耳、狐耳、兎耳、狼耳、竜角、尻尾、翼、鱗、肉球、蹄"],
  ["怪異・ホラー", "雪女、座敷童、狐の嫁入り、かぐや、竜宮、鬼、天狗、河童、付喪神、ぬらりひょん、妖怪、百鬼、あやかし、モノノケ、境界人、半妖、憑き物、封印物、都市伝説、心霊、廃校、肝試し、怪異、七不思議"],
  ["メカ", "アンドロイド、サイボーグ、人工知能、クローン、宇宙海賊、整備士、観測者、棄民、最終兵器、量産機、パイロット、変形、合体、同調、搭乗"],
  ["神話・童話", "戦乙女、冥王、太陽神、月神、海神、半神、英雄、竜殺し、預言者、ガラスの靴、毒りんご、赤ずきん、眠り姫、魔鏡、狼"],
  ["能力・魔術", "透視、予知、飛行、透明、再生、時間停止、瞬間移動、読心、硬化、バリア、異能、制約、代償、吸収、コピー能力、師弟、限界突破、魔眼、刻印、術式、結界、禁呪、魔導書、反動、退魔、式神、呪術、霊視、聖杯、言霊、詠唱、無詠唱、範囲攻撃、バフ、デバフ、無敵、即死"],
  ["魔法少女", "変身、コンパクト、魔杖、魔法の宝石、決め台詞、使い魔、悪の女幹部、浄化、見習い、魔法少女"],
  ["食べ物・飲み物", "弁当、カップ麺、ラーメン、カツ丼、カレー、おにぎり、スイーツ、駄菓子、深夜飯、メロンソーダ、ラムネ、コーヒー牛乳、紅茶、日本茶、エナドリ、お酒、ココア、タピオカ、缶コーヒー"]
];

var DATA_URA = [
  ["恋愛タイプ", "沼男、メンヘラ製造機、ダメンズ、クズ男、ヒモ、本命童貞、蛙化、キープ、恋愛体質、恋愛脳、絶食系、魔性の女、こじらせ女子、ロールキャベツ男子、多情、一途、薄情、惚れっぽ、溺愛、攻め、受け、恋愛休止、二股、敏感、即落ち、逃げ癖、駆け引き、鈍感"],
  ["訳アリ", "訳アリ、不倫、浮気性、略奪愛、政略結婚、契約結婚、出戻り、腹違い、隠し子、身代わり、駆け落ち、素性不明、二重生活、裏名、秘密主義、謎めき、含み笑い、裏垢、旧名、縁切り、昼顔、夜顔、素顔、酔いどれ"],
  ["夜の街", "キャバ嬢、ホステス、黒服、港区女子、太客、痛客、色恋営業、源氏名、遊女、芸者、女衒、夜勤、接待、終電逃し"],
  ["大人の色気", "美魔女、熟女、枯れオジ、雄っぱい、ファム・ファタール、傾国、高嶺の花、むっつり、奉仕型、妖艶、色香、悩殺、フェロモン、眼力、濡れ髪、しっとり、うっとり、振り返り、キスマーク、えちえち、エロかわ、谷間、むちむち"],
  ["魔性", "魔性、麗人、色男、悪女、色仕掛け、翻弄、焦らし、弄び、蠱惑、インキュバス、夢魔"],
  ["誘い", "口説き、ナンパ、悪戯、からかい、挑発、茶化し、匂わせ"],
  ["余裕", "包容、姉御、兄貴、世慣れ、場慣れ、リード、対等、面倒見、有能、聞き役、若見え、貫禄、初々、円熟"],
  ["執着・依存", "執着、偏愛、未練、思慕、妄信、愛着、沼、束縛、マーキング、詮索、共依存、確認癖"],
  ["支配", "女王様、ご主人様、主導権、容赦なし、拘束"],
  ["服従", "従順、忠犬、献身、忠実、言いなり、従者、待つ身、しゅん"],
  ["甘え", "おねだり、べったり、泣きつき、甘やかし、甘やかされ、噛み癖"],
  ["尽くし", "手料理、看病、報われず、尽くす、過保護、髪結び、なでなで、買い与え、膝枕"],
  ["強がり", "強がり、意地、泣き笑い、仏頂面、拗ね、取り繕い、自己嫌悪、塩対応、過干渉"],
  ["背徳", "禁断、背徳、スリル、退廃、耽美、放蕩、破戒、疚しさ、鉄面皮、秘恋"],
  ["間柄", "恋人、愛人、元サヤ、内通、理解者、飲み友、相談役、遊び人、世話役、初デート、絶縁、引きずり、追わない、不干渉"],
  ["戸籍", "人妻、未亡人、独身貴族、バツイチ、既婚、半同棲、独居"],
  ["暮らし", "同棲、別居、週末婚、合鍵、綺麗好き、散らかり、もてなし、長風呂、髭"],
  ["装い", "スリット、背中開き、黒ドレス、赤ドレス、ガウン、ピンヒール、開き襟、童貞を殺す服、透けニット、彼シャツ、バックシャン、シースルー、ハイレグ、ボディコン、ボンテージ、花魁、白拍子"],
  ["接触", "手繋ぎ、抱擁、肩枕、指絡め、羽織らせ、ゼロ距離、密着、添い寝"],
  ["視線・所作", "熱視線、伏し目、色目、秋波、ロックオン、首かしげ、唇噛み、裾つまみ、目配せ、髪いじり"],
  ["声色", "囁き、耳打ち、寝息、鼻声、言い淀み、敬語崩れ"],
  ["酒・夜食", "酒豪、ほろ酔い、晩酌、日本酒、ワイン、ウイスキー、カクテル、夜ラーメン、TKG、コンビニ飯、あーん"],
  ["夜型・朝", "夜型、オール、朝帰り、二度寝、昼寝、不機嫌、常夜灯、抱き枕"],
  ["金・嗜好", "奢り、奢られ、見栄、倹約、矜持、地味、派手、だぼ、すっぴん、甘党、辛党、時間厳守、遅刻魔"],
  ["連絡・写真", "既読待ち、撮影拒否、顔隠し"],
  ["夜の過ごし方", "夜景、バー、レイトショー、ジャズ、ドライブ、夜散歩、鼻歌、ピアノ、レコード、深夜ラジオ"],
  ["街・移動", "ネオン、屋台、相合傘、助手席"],
  ["香り・花・石", "ムスク、香水、百合、昼顔、夜顔、指輪、石鹸、残り香"],
  ["季節・月・動物", "満月、黒猫、狼、野良"]
];

var DATA_CHAOTIC = [
  ["コズミックホラー", "邪神、旧支配者、外なる神、深きもの、SAN値、発狂、深淵、虚無、特異点"],
  ["怪談・都市伝説", "SCP、口裂け女、八尺様、くねくね、メリーさん、人面犬、ドッペルゲンガー、コトリバコ、バックルーム、因習村、呪物"],
  ["狂気・実験", "狂戦士、シリアルキラー、人格破綻、洗脳、改造人間、人造人間、ホムンクルス、強化人間、実験体、失敗作、生体兵器、マッドサイエンティスト、被験者、観察者、記録魔、学会追放、地下実験、暴走、試作品"],
  ["変異", "寄生、憑依、融合、群体、不定形、結晶化、石化、複製体、人外化、神格化、獣化、植物化、機械化、機械腕、人形化、球体関節、陶器肌、幽霊化、変成、擬態、異形、三つ目、巨大化、縮小化、手乗り"],
  ["カルト・禁忌", "教祖、生贄、人柱、黒魔術、悪魔崇拝、異端審問官、破滅願望、禁足地、蠱毒、即身仏、秘密結社、二重スパイ、幹部、異端、破門、異教、偶像、無神論者、狂信者、改宗、禁書、焚書"],
  ["混沌の役", "トリックスター、愉快犯、道化、ジョーカー、裏ボス、隠しボス、世界の敵、イレギュラー、災厄、メタ発言、デウスエクスマキナ、生存枠、語り部、負け台詞、部下愛、跪き、叛逆騎士、趣味人、お忍び、隠居"],
  ["呪い・運命", "事故物件、忌み名、妖刀、呪言、邪視、因縁、予言、赤い糸、悪堕ち"],
  ["炎・氷・雷", "黒炎、蒼炎、吹雪、業火、オーロラ、火属性、水属性、風属性、土属性、雷属性、光属性、闇属性"],
  ["影・鏡・夢", "影渡り、影縫い、影潜り、影踏み、鏡写し、割れ鏡、写し身、夢渡り、夢喰い、夢日記、正夢"],
  ["血・不死", "血盟、渇き、牙、貧血、緋眼、不死、疲れ知らず、不眠不休、絶食、死に損ない、棺"],
  ["時空・召喚", "加速、減速、巻き戻し、過去視、時限発火、異界門、精霊、武器召喚、契約獣、召喚陣"],
  ["治癒・毒", "自己治癒、解毒、毒生成、眠り毒、麻痺毒、毒耐性、毒花、不治"],
  ["魅了・精神", "邪眼、魔声、魔香、解呪、暗示、記憶改変、感情共有、サイレンス"],
  ["感覚・物理", "超聴覚、超視覚、超嗅覚、気配遮断、暗視、共感覚、磁力、超重量、超軽量、弾力"],
  ["神・天使・悪魔", "神託、小神、土地神、片羽、職務放棄、羽繕い、守護、悪知恵"],
  ["ゴシック", "黒レース、ベルベット、コルセット、十字架、薔薇、蝙蝠、蜘蛛の巣、スカル、燭台"],
  ["サイバー", "ネオンライン、LEDマスク、ホロ投影、電子タトゥー、光る瞳、接続端子、マニピュレーター"],
  ["スチーム", "真鍮ゴーグル、歯車、革ベルト、飛行帽"],
  ["宗教衣", "修道服、神父服、巫女装束、袈裟、司祭衣、ロザリオ、数珠、頭巾、白装束"],
  ["軍装・騎士", "軍医、制帽、将校コート、叛旗"],
  ["仮面", "狐面、猫面、鬼面、般若、能面、半面、仮面舞踏、ガスマスク、目隠し布、ペストマスク"],
  ["翼・角・尾", "黒翼、白翼、蝙蝠翼、片翼、羊角、竜尾、光輪"],
  ["傷・欠損", "黒眼帯、白眼帯、腕包帯、首包帯、古傷、縫い跡、義眼、隻腕、隻眼、義手"],
  ["人形", "人形師、ビスク、フランス人形、操り糸、腹話術、ドールハウス"],
  ["見世物・劇場", "サーカス、空中ブランコ、綱渡り、奇術、猛獣、団長、花形、裏方、代役、主演"],
  ["塔・廃墟・迷宮", "地下室、隠し部屋、開かずの間、案内人、廃城、廃村、廃線、廃校舎"],
  ["深海・宇宙", "深海、海蛇、ブラックホール、彗星、流星群、二重星、宇宙船、銀河、宇宙飛行士"],
  ["庭・標本", "茨、夜咲き、黒い花、庭師、標本室"],
  ["天候使い", "雨乞い、雷使い、霧使い、風使い、雪使い、嵐の目"],
  ["香と煙", "線香、伽羅、白檀、煙管、香炉、紫煙、無香"],
  ["収集", "コンプ勢、秘蔵、自慢屋、目利き"],
  ["街・学校の裏", "ネオン街、旧校舎、ナイトプール"],
  ["境界の職業", "渡し守、墓守、灯台守、記録官、名付け人、生存者、記録係"],
  ["異界の食卓", "禁食、毒見、呪具、共食、無味"],
  ["カオスの花", "黒薔薇、黒百合、彼岸花、曼珠沙華、トリカブト、鈴蘭、烏、黒蝶、月蝕、日蝕"],
  ["色・音・しるし", "真紅、漆黒、心音、黒太陽、黒い月、二重影、永夜"]
];

var HUES = ["#c2457a","#d97706","#0e7c86","#6d4fc2","#b8862b","#2f7d4f","#2563eb","#9333ea","#be3455","#0f766e"];
var HUES_URA = ["#d98aa5","#cfa15f","#b39dd1","#cc7d92","#a3b18a","#8fb0c2","#cf8a6b","#bd9478","#c98aa8","#93a8c9"];
var HUES_CHAOTIC = ["#b18cff","#67e8f9","#f0abfc","#93c5fd","#6ee7b7","#fcd34d","#fda4af","#c4b5fd","#5eead4","#f9a8d4"];
var DECKS = { omote: DATA_OMOTE, ura: DATA_URA, chaotic: DATA_CHAOTIC };
function countWords(data){
  return data.reduce(function(sum, row){ return sum + row[1].split("、").length; }, 0);
}
var SIZE = {
  omote: countWords(DATA_OMOTE),
  ura: countWords(DATA_URA),
  chaotic: countWords(DATA_CHAOTIC)
};
SIZE.all = SIZE.omote + SIZE.ura + SIZE.chaotic;
var SIDES = ["omote", "ura", "chaotic"];
var SIDE_LABEL = { omote: "表", ura: "裏", chaotic: "混" };
var SIDE_HUES = { omote: HUES, ura: HUES_URA, chaotic: HUES_CHAOTIC };

function groupFor(cat, side){
  if (side === "ura") return "裏モード";
  if (side === "chaotic") return "カオティック";
  var look = {"髪":1,"目":1,"顔・表情":1,"体格・肌":1,"フェチ":1,"界隈系":1,"パンク・ストリート":1,"きれいめ・モード":1,"メイク・飾り":1,"衣装の記号":1,"制服・運動着":1,"特別な服":1,"民族衣装":1,"着こなし":1,"象徴の装い":1,"小物・装備":1,"オタク道具":1,"足元":1,"種族":1,"人外パーツ":1,"怪異・ホラー":1,"神話・童話":1};
  var mind = {"性格":1,"デレ":1,"拗らせ・恋":1,"ギャップ・弱点":1,"得意・技能":1,"オーラ・主義":1,"オタク略語":1,"ネットミーム":1,"日常・体質":1,"仕草":1,"声":1,"口調":1,"生い立ち・動機":1,"方言":1,"食べ物・飲み物":1};
  var bond = {"一人称・呼び方":1,"関係":1,"相棒":1,"家族":1,"年齢・性別":1,"生活圏":1,"物語の役":1};
  var job = {"オタク趣味":1,"日常の趣味":1,"学校":1,"学びの場":1,"部活":1,"競技":1,"職業":1,"創作・バンド":1,"裏稼業・不良":1,"定番の職":1,"バトル職":1,"歴史・時代":1,"ファンタジー":1};
  var power = {"武器":1,"物語の核":1,"能力・魔術":1,"魔法少女":1,"メカ":1};
  if (look[cat]) return "見た目";
  if (mind[cat]) return "性格";
  if (bond[cat]) return "関係";
  if (job[cat]) return "職";
  if (power[cat]) return "能力";
  return "設定";
}
function buildCards(data, side){
  var list = [];
  var hues = SIDE_HUES[side];
  data.forEach(function(row, ci){
    var group = groupFor(row[0], side);
    row[1].split("、").forEach(function(name){
      var no = list.length + 1;
      list.push({ id: side + "-" + no, no: no, name: name, cat: row[0], group: group, hue: hues[ci % hues.length], side: side });
    });
  });
  return list;
}
var BASE_CARDS = {
  omote: buildCards(DATA_OMOTE, "omote"),
  ura: buildCards(DATA_URA, "ura"),
  chaotic: buildCards(DATA_CHAOTIC, "chaotic")
};
var EXISTING_NAMES = {};
SIDES.forEach(function(side){
  BASE_CARDS[side].forEach(function(c){ EXISTING_NAMES[c.name] = true; });
});
var CAT_INDEX = { omote: {}, ura: {}, chaotic: {} };
SIDES.forEach(function(side){
  DECKS[side].forEach(function(row, ci){ CAT_INDEX[side][row[0]] = ci; });
});

/* User-added keywords. Shared ones come from the server; this browser keeps a copy. */
var CUSTOM_KEY = "300shu-xing-kadogemu:custom-keywords:v1";
var CUSTOM_MAX_LEN = 20;
var NOTE_MAX = 80;
var GLOSS_KEY = "attr-gloss-v1";
function cleanNote(value){
  return String(value || "").replace(/[\u0000-\u001f]/g, "").trim().replace(/\s+/g, " ").slice(0, NOTE_MAX);
}
function glossKey(name, cat){ return name + "\0" + cat; }
function loadGlossNotes(){
  var map = {};
  try {
    var parsed = JSON.parse(window.localStorage.getItem(GLOSS_KEY) || "{}");
    if (!parsed || typeof parsed !== "object") return map;
    Object.keys(parsed).forEach(function(key){
      if (typeof parsed[key] !== "string") return;
      map[key] = cleanNote(parsed[key]);
    });
  } catch (e) {}
  return map;
}
var glossNotes = loadGlossNotes();
function saveGlossNotes(){
  try { window.localStorage.setItem(GLOSS_KEY, JSON.stringify(glossNotes)); } catch (e) {}
}
function hasGlossOverride(name, cat){
  return Object.prototype.hasOwnProperty.call(glossNotes, glossKey(name, cat));
}
function shownGloss(name, cat){
  if (hasGlossOverride(name, cat)) return glossNotes[glossKey(name, cat)];
  return glossFor(name, cat) || "";
}
function makeCustomCard(name, cat, side){
  var ci = CAT_INDEX[side][cat];
  var hues = SIDE_HUES[side];
  return {
    id: "custom-" + side + "-" + encodeURIComponent(name),
    no: null, name: name, cat: cat, group: "追加キーワード",
    hue: hues[(ci || 0) % hues.length], side: side, custom: true,
    shared: false, mine: true
  };
}
function isCustomNameTaken(name, pool){
  if (EXISTING_NAMES[name]) return true;
  return SIDES.some(function(side){
    return pool[side].some(function(c){ return c.name === name; });
  });
}
function loadCustomCards(){
  var pool = { omote: [], ura: [], chaotic: [] };
  var raw = null;
  try { raw = window.localStorage.getItem(CUSTOM_KEY); } catch(e){ return pool; }
  if (!raw) return pool;
  var parsed;
  try { parsed = JSON.parse(raw); } catch(e){ return pool; }
  SIDES.forEach(function(side){
    var rows = parsed && Array.isArray(parsed[side]) ? parsed[side] : [];
    rows.forEach(function(row){
      if (!row || typeof row.name !== "string" || typeof row.cat !== "string") return;
      var name = row.name.trim();
      if (!name || name.length > CUSTOM_MAX_LEN) return;
      /* Keep keywords whose category was renamed/removed in a deck
         revision: they stay drawable and are listed under the old
         category name (see appendDeck). */
      if (isCustomNameTaken(name, pool)) return;
      var card = makeCustomCard(name, row.cat, side);
      card.shared = row.shared === true;
      card.mine = row.mine !== false;
      card.note = cleanNote(row.note);
      if (card.note && !hasGlossOverride(name, row.cat)) glossNotes[glossKey(name, row.cat)] = card.note;
      pool[side].push(card);
    });
  });
  return pool;
}
var customCards = loadCustomCards();
function saveCustomCards(){
  try {
    var saved = {};
    SIDES.forEach(function(side){
      saved[side] = customCards[side].map(function(c){
        var key = glossKey(c.name, c.cat);
        var note = hasGlossOverride(c.name, c.cat) ? glossNotes[key] : cleanNote(c.note);
        return { name: c.name, cat: c.cat, shared: !!c.shared, mine: c.mine !== false, note: note };
      });
    });
    window.localStorage.setItem(CUSTOM_KEY, JSON.stringify(saved));
    return true;
  } catch(e){ return false; }
}
function computePools(){
  var pools = {};
  SIDES.forEach(function(side){
    pools[side] = BASE_CARDS[side].concat(customCards[side]);
  });
  pools.mix = [];
  return pools;
}
var CARDS = computePools();
var activeSides = { omote: true, ura: true, chaotic: true };
function activeList(){
  return SIDES.filter(function(side){ return activeSides[side]; });
}
function many(){ return activeList().length > 1; }
function themeMode(){
  var on = activeList();
  return on.length === 1 ? on[0] : "mix";
}
function syncPool(){
  cards = [];
  activeList().forEach(function(side){ cards = cards.concat(CARDS[side]); });
  document.body.dataset.mode = themeMode();
}
var cards = [];
syncPool();

var handEl = document.getElementById("hand");
var drawBtn = document.getElementById("drawBtn");
var toastEl = document.getElementById("toast");
var reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/* 裏面のロゴ。三つの「6」を巴に組み、まわりの六つの点は六枚の札。 */
var SIX = "M-15 -19C-15 -37 -3 -50 17 -51C7 -46 0 -40 -3 -32.5A15 15 0 1 1 -15 -19ZM-6 -19A6.2 6.2 0 1 0 6.4 -19A6.2 6.2 0 1 0 -6 -19Z";
var BACK_LOGO =
  '<span class="logo" aria-hidden="true">' +
    '<svg viewBox="-66 -66 132 132">' +
      '<circle r="62" fill="none" stroke="currentColor" stroke-width="1.6"/>' +
      '<circle r="56.5" fill="none" stroke="currentColor" stroke-width=".7" opacity=".6"/>' +
      [0, 120, 240].map(function(a){ return '<path d="' + SIX + '" fill="currentColor" fill-rule="evenodd" transform="rotate(' + a + ')"/>'; }).join("") +
      [30, 90, 150, 210, 270, 330].map(function(a){ return '<circle cy="-62" r="3.4" fill="currentColor" transform="rotate(' + a + ')"/>'; }).join("") +
    '</svg>' +
    '<span class="logoWord">属性<i>666</i></span>' +
  '</span>';

var slots = [];   // {el, card, keep}
var draws = 0;
var busy = false;
var echoCard = null;
var echoSlot = -1;
var opened = false;

function esc(s){ return s.replace(/&/g,"&amp;").replace(/</g,"&lt;"); }
function pad(n){ return ("00" + n).slice(-3); }
function numberLabel(c){
  if (c.custom) return "追加";
  return "No." + pad(c.no);
}

function buildSlots(){
  var veil = document.createElement("div");
  veil.className = "glossVeil";
  veil.hidden = true;
  document.body.appendChild(veil);
  var pop = document.createElement("div");
  pop.className = "glossPop";
  pop.hidden = true;
  pop.innerHTML = '<p class="glossTerm"></p><p class="glossCat"></p><p class="glossBody"></p><textarea class="glossEdit" hidden maxlength="80" aria-label="補足"></textarea><p class="glossHint">ダブルタップで直す</p>';
  document.body.appendChild(pop);
  var glossOpen = false;
  var glossCard = null;
  var glossTaps = 0;
  var glossTimer = 0;
  var glossEdit = pop.querySelector(".glossEdit");
  function commitGloss(){
    if (!glossCard || !pop.classList.contains("editing")) return;
    var text = cleanNote(glossEdit.value);
    var key = glossKey(glossCard.name, glossCard.cat);
    glossNotes[key] = text;
    saveGlossNotes();
    if (glossCard.custom){
      glossCard.note = text;
      saveCustomCards();
    }
    slots.forEach(function(s){
      if (s.card && s.card.name === glossCard.name && s.card.cat === glossCard.cat) paint(s);
    });
    pop.classList.remove("editing");
    glossEdit.hidden = true;
    pop.querySelector(".glossBody").hidden = false;
    pop.querySelector(".glossHint").hidden = false;
  }
  function beginGlossEdit(){
    if (!glossCard) return;
    pop.classList.add("editing");
    pop.querySelector(".glossBody").hidden = true;
    pop.querySelector(".glossHint").hidden = true;
    glossEdit.hidden = false;
    glossEdit.value = shownGloss(glossCard.name, glossCard.cat);
    glossEdit.focus();
    var height = pop.offsetHeight;
    var top = parseFloat(pop.style.top) || 0;
    if (top + height > window.innerHeight - 12) pop.style.top = Math.max(12, window.innerHeight - height - 12) + "px";
  }
  function hideGloss(){
    commitGloss();
    glossOpen = false;
    glossCard = null;
    pop.hidden = true;
    veil.hidden = true;
  }
  function showGloss(slot, x, y){
    var c = slot.card;
    if (!c) return;
    pop.querySelector(".glossTerm").textContent = c.name;
    pop.querySelector(".glossCat").textContent = c.cat;
    var body = pop.querySelector(".glossBody");
    var text = shownGloss(c.name, c.cat);
    body.hidden = false;
    body.textContent = text || "補足はありません。";
    pop.querySelector(".glossHint").hidden = false;
    glossEdit.hidden = true;
    pop.classList.remove("editing");
    glossCard = c;
    var width = Math.min(320, window.innerWidth - 24);
    pop.style.width = width + "px";
    veil.hidden = false;
    pop.hidden = false;
    var height = pop.offsetHeight;
    var left = Math.max(12, Math.min(x - width / 2, window.innerWidth - width - 12));
    var top = y - height - 20;
    if (top < 12) top = Math.min(y + 36, window.innerHeight - height - 12);
    pop.style.left = left + "px";
    pop.style.top = top + "px";
    glossOpen = true;
  }
  function dismissGloss(e){
    e.preventDefault();
    e.stopPropagation();
    hideGloss();
  }
  veil.addEventListener("pointerdown", dismissGloss);
  pop.addEventListener("pointerdown", function(e){
    if (pop.classList.contains("editing")){
      e.stopPropagation();
      return;
    }
    glossTaps++;
    clearTimeout(glossTimer);
    if (glossTaps >= 2){
      glossTaps = 0;
      e.preventDefault();
      e.stopPropagation();
      beginGlossEdit();
      return;
    }
    glossTimer = setTimeout(function(){
      glossTaps = 0;
      hideGloss();
    }, 320);
  });
  glossEdit.addEventListener("keydown", function(e){
    if (e.key === "Enter"){
      e.preventDefault();
      hideGloss();
    }
  });
  document.addEventListener("pointerdown", function(e){
    if (!glossOpen || pop.hidden) return;
    if (pop.contains(e.target)) return;
    if (e.target.closest && e.target.closest("#hand .card")) return;
    hideGloss();
  }, true);
  for (var i = 0; i < 6; i++){
    var slot = document.createElement("div");
    slot.className = "slot facedown";
    slot.style.setProperty("--i", String(i));
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "card flipped";
    btn.setAttribute("aria-pressed", "false");
    btn.setAttribute("aria-label", "伏せたカード。タップでめくる");
    btn.innerHTML =
      '<span class="sheet">' +
        '<span class="face front">' +
          '<span class="keep" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M8 10V8a4 4 0 0 1 8 0v2h1.2A1.8 1.8 0 0 1 19 11.8v7.4A1.8 1.8 0 0 1 17.2 21H6.8A1.8 1.8 0 0 1 5 19.2v-7.4A1.8 1.8 0 0 1 6.8 10H8zm2 0h4V8a2 2 0 0 0-4 0v2z"/></svg></span>' +
          '<span class="top"><span class="no"></span><span class="cat"></span></span>' +
          '<span class="attr"></span>' +
          '<span class="group"></span>' +
        '</span>' +
        '<span class="face back">' + BACK_LOGO + '</span>' +
      '</span>';
    (function(idx, btn){
      var startX = 0;
      var startY = 0;
      var pid = null;
      var held = false;
      var moved = false;
      var armed = false;
      var lastX = 0;
      var lastY = 0;
      var timer = 0;
      var SWIPE = 78;
      function current(){ return slots[idx]; }
      function track(el, dx, dy){
        var dist = Math.hypot(dx, dy);
        var t = Math.min(dist / SWIPE, 1);
        el.classList.add("dragging");
        el.parentElement.classList.add("lifting");
        el.style.transform = "translate(" + dx + "px," + dy + "px) rotate(" + (dx * 0.045) + "deg)";
        el.style.opacity = String(1 - t * 0.62);
        armed = dist >= SWIPE;
        el.classList.toggle("armed", armed);
      }
      function releaseDrag(el, commit, done){
        el.classList.remove("dragging", "armed");
        if (!commit || reduced){
          el.classList.add("settle");
          el.style.transform = "";
          el.style.opacity = "";
          el.parentElement.classList.remove("lifting");
          setTimeout(function(){ el.classList.remove("settle"); }, 280);
          if (commit && done) done();
          return;
        }
        var dist = Math.hypot(lastX, lastY) || 1;
        leaveScent(el, lastX, lastY);
        el.classList.add("settle");
        el.style.transform = "translate(" + (lastX / dist * 260) + "px," + (lastY / dist * 260) + "px) rotate(" + (lastX * 0.07) + "deg) scale(0.56)";
        el.style.opacity = "0";
        setTimeout(function(){
          el.classList.remove("settle");
          el.style.transform = "";
          el.style.opacity = "";
          el.parentElement.classList.remove("lifting");
          if (done) done();
        }, 160);
      }
      function stopFollow(){
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        window.removeEventListener("pointercancel", onCancel);
      }
      function onMove(e){
        if (pid !== e.pointerId || held) return;
        var dx = e.clientX - startX;
        var dy = e.clientY - startY;
        if (Math.hypot(dx, dy) <= 10) return;
        moved = true;
        clearTimeout(timer);
        if (current().keep) return;
        if (e.cancelable) e.preventDefault();
        lastX = dx;
        lastY = dy;
        track(btn, dx, dy);
      }
      function onUp(e){
        if (pid !== e.pointerId) return;
        stopFollow();
        clearTimeout(timer);
        pid = null;
        if (held) return;
        if (current().keep){
          if (moved){
            moved = false;
            return;
          }
          if (busy || !current().card) return;
          toggleKeep(current());
          return;
        }
        if (moved){
          if (armed) playThrow();
          releaseDrag(btn, armed, function(){
            redrawOne(current());
          });
          return;
        }
        if (busy || !current().card) return;
        toggleKeep(current());
      }
      function onCancel(){
        stopFollow();
        clearTimeout(timer);
        pid = null;
        held = false;
        if (moved && !current().keep) releaseDrag(btn, false);
        moved = false;
        armed = false;
      }
      btn.addEventListener("pointerdown", function(e){
        if (e.button != null && e.button !== 0) return;
        if (!opened || btn.parentElement.classList.contains("facedown")) return;
        if (glossOpen){
          hideGloss();
          return;
        }
        if (busy || !current().card || btn.classList.contains("settle")) return;
        startX = e.clientX;
        startY = e.clientY;
        lastX = 0;
        lastY = 0;
        pid = e.pointerId;
        held = false;
        moved = false;
        armed = false;
        stopFollow();
        window.addEventListener("pointermove", onMove, { passive: false });
        window.addEventListener("pointerup", onUp);
        window.addEventListener("pointercancel", onCancel);
        clearTimeout(timer);
        timer = setTimeout(function(){
          if (pid == null || moved) return;
          held = true;
          showGloss(current(), startX, startY);
        }, 520);
      });
      btn.addEventListener("click", function(e){
        e.preventDefault();
        if (!opened) cutDeck(idx);
      });
      btn.addEventListener("contextmenu", function(e){ e.preventDefault(); });
    })(i, btn);
    slot.appendChild(btn);
    handEl.appendChild(slot);
    slots.push({ el: btn, card: null, keep: false });
  }
}

function toggleKeep(slot){
  if (busy || !slot.card) return;
  if (slot.keep) releaseKeep(slot);
  else {
    slot.keep = true;
    window.dispatchEvent(new CustomEvent("attr-keep", { detail: { name: slot.card.name, on: true } }));
  }
  slot.el.setAttribute("aria-pressed", String(slot.keep));
  paint(slot);
  updateSummary();
  var full = slots.every(function(s){ return s.keep && s.card; });
  if (slot.keep && full) playSeal(handClashes());
  else playKeep(slot.keep);
  applySeal(slot.keep && full);
  renderEcho();
}

function redrawOne(slot){
  if (busy || !slot.card || slot.keep) return false;
  if (slot.keep) releaseKeep(slot);
  slot.el.setAttribute("aria-pressed", "false");
  var used = slots.filter(function(s){ return s.card; }).map(function(s){ return s.card.id; });
  var previous = slot.card;
  var fresh = pick(used, 1);
  slot.card = fresh[0] || null;
  if (!slot.card){
    slot.el.classList.add("flipped");
    updateSummary();
    return false;
  }
  paint(slot);
  slot.el.classList.remove("flipped");
  slot.el.style.animationDelay = "0s";
  if (previous) setEcho(previous, slots.indexOf(slot));
  arrive(slot, 0);
  draws++;
  setDrawCount();
  updateSummary();
  if (window.__attrOnDraw) window.__attrOnDraw();
  else window.__attrDrawsPending = (window.__attrDrawsPending || 0) + 1;
  return true;
}

var CLASH = [
  ["甘えん坊", "無愛想"],
  ["熱血", "ダウナー系"],
  ["素直", "天邪鬼"],
  ["正直", "嘘つき"],
  ["慎重", "猪突"],
  ["几帳面", "大雑把"],
  ["お人好し", "腹黒"],
  ["脳天気", "ネガティブ"],
  ["泣き虫", "戦闘狂"],
  ["ツンデレ", "クーデレ"],
  ["ツンデレ", "無感情"],
  ["肉食", "草食"],
  ["ドS", "ドM"],
  ["自由", "規律"],
  ["理想", "現実"],
  ["陽キャ", "陰キャ"],
  ["鋼メンタル", "豆腐メンタル"],
  ["傲慢", "平穏"]
];
function handClashes(){
  var names = {};
  slots.forEach(function(s){
    if (s.keep && s.card) names[s.card.name] = true;
  });
  return CLASH.some(function(pair){ return names[pair[0]] && names[pair[1]]; });
}
function applySeal(announce){
  var full = slots.every(function(s){ return s.keep && s.card; });
  var clash = full && handClashes();
  document.body.classList.toggle("hand-sealed", full && !clash);
  document.body.classList.toggle("hand-tense", full && clash);
  if (announce && full) window.dispatchEvent(new CustomEvent("attr-sealed"));
}
function playSeal(clash){
  whenRunning(function(ctx){
    var notes = clash ? [523.25, 622.25, 783.99] : [523.25, 659.25, 783.99, 1046.5];
    notes.forEach(function(freq, i){ chime(ctx, freq, 0.62, 0.12, i * 0.035); });
  });
}
function leaveScent(el, dx, dy){
  var host = el.parentElement;
  if (!host || reduced) return;
  var trail = document.createElement("span");
  trail.className = "swipeTrail";
  var angle = Math.atan2(dy, dx) * 180 / Math.PI;
  trail.style.left = "50%";
  trail.style.top = "50%";
  trail.style.transform = "translate(-50%, -50%) rotate(" + angle + "deg)";
  trail.style.background = "linear-gradient(90deg, transparent, " + (el.style.getPropertyValue("--hue") || "#e3b959") + ", transparent)";
  host.appendChild(trail);
  setTimeout(function(){ trail.remove(); }, 460);
}
function renderEcho(){
  var el = document.getElementById("echo");
  if (!el) return;
  var open = slots.some(function(s){ return !s.keep; });
  if (!echoCard || !open){
    el.hidden = true;
  } else {
    el.hidden = false;
    el.textContent = echoCard.name;
  }
  markEcho();
}
function markEcho(){
  var nodes = document.querySelectorAll("#deck .chip");
  for (var i = 0; i < nodes.length; i++){
    var chip = nodes[i];
    var on = echoCard && chip.dataset.name === echoCard.name && chip.dataset.cat === echoCard.cat && chip.dataset.side === echoCard.side;
    chip.classList.toggle("is-echo", !!on);
  }
}
function setEcho(card, index){
  echoCard = card;
  echoSlot = index;
  renderEcho();
}
function armEcho(name, cat, side){
  var card = cards.find(function(c){ return c.name === name && c.cat === cat && c.side === side; });
  if (!card){
    toast("この言葉はいまセットできません");
    return;
  }
  if (slots.some(function(s){ return s.card && s.card.id === card.id; })){
    toast("その言葉は手札にあります");
    return;
  }
  var index = echoSlot;
  if (!(index >= 0 && slots[index] && !slots[index].keep)){
    var open = slots.filter(function(s){ return !s.keep; })[0];
    index = open ? slots.indexOf(open) : 0;
  }
  setEcho(card, index);
  toast(name + "を引き直しにセットしました");
}
function restoreEcho(){
  if (!echoCard || busy) return;
  var slot = slots[echoSlot];
  if (!slot || slot.keep) slot = slots.filter(function(s){ return s.card && !s.keep; })[0] || null;
  if (!slot) return;
  if (slots.some(function(s){ return s.card && s.card.id === echoCard.id; })){
    echoCard = null;
    renderEcho();
    return;
  }
  slot.card = echoCard;
  echoCard = null;
  renderEcho();
  paint(slot);
  slot.el.classList.remove("flipped");
  arrive(slot, 0);
  updateSummary();
  whenRunning(function(ctx){ chime(ctx, 392, 0.28, 0.12, 0); });
}
function dayKey(){
  var d = new Date();
  return d.getFullYear() + "-" + (d.getMonth() + 1) + "-" + d.getDate();
}
function firstHandOfDay(){
  try { return window.localStorage.getItem("attr-cut-day") !== dayKey(); }
  catch (e) { return false; }
}
function markHandOfDay(){
  try { window.localStorage.setItem("attr-cut-day", dayKey()); } catch (e) {}
}
/* めくる。触れた札が先に返り、残りは近い順に続く。 */
function cutDeck(from){
  if (opened || busy) return;
  opened = true;
  var hidden = slots.filter(function(s){ return s.el.parentElement.classList.contains("facedown"); });
  document.body.classList.remove("hand-awaiting");
  var long = firstHandOfDay();
  markHandOfDay();
  if (!slots.some(function(s){ return s.card; })) draw();
  else {
    var before = slots.filter(function(s){ return s.card; }).length;
    fill();
    if (slots.filter(function(s){ return s.card; }).length > before){
      draws++;
      setDrawCount();
      if (window.__attrOnDraw) window.__attrOnDraw();
      else window.__attrDrawsPending = (window.__attrDrawsPending || 0) + 1;
    }
  }
  var full = slots.every(function(s){ return s.keep && s.card; });
  applySeal(full);
  revealHand(hidden, slots[from] || hidden[0], long);
}
function revealHand(hidden, first, long){
  if (!hidden.length || !first) return;
  function center(s){
    var box = s.el.parentElement.getBoundingClientRect();
    return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
  }
  var origin = center(first);
  var order = hidden.map(function(s){
    var c = center(s);
    return { slot: s, far: Math.hypot(c.x - origin.x, c.y - origin.y) };
  }).sort(function(a, b){ return a.far - b.far; });
  order.forEach(function(job, i){
    var host = job.slot.el.parentElement;
    var wait = i ? (long ? 620 + (i - 1) * 210 : 360 + (i - 1) * 120) : 0;
    function turn(){
      host.classList.remove("facedown");
      if (!reduced && job.slot.card){
        host.classList.add("revealing");
        setTimeout(function(){ host.classList.remove("revealing"); }, 720);
      }
      playLand(long && i === order.length - 1);
    }
    if (reduced || !wait) turn();
    else setTimeout(turn, wait);
  });
}
function showOpening(){
  var left = slots.filter(function(s){ return s.el.parentElement.classList.contains("facedown"); }).length;
  var lead = document.getElementById("openingLead");
  var btn = document.getElementById("cutPrompt");
  if (lead) lead.textContent = left === slots.length ? "6枚そろうと、ひとりのキャラになる。" : "キープした札が待っている。";
  if (btn) btn.textContent = left === slots.length ? "カードをめくる" : left ? "残り" + left + "枚をめくる" : "続きから";
}

var audioCtx = null;
function audio(){
  if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  return audioCtx;
}
function whenRunning(fn){
  try {
    var ctx = audio();
    if (ctx.state === "running") fn(ctx);
    else {
      var pending = ctx.resume();
      if (pending && pending.then) pending.then(function(){ fn(ctx); }).catch(function(){});
      else fn(ctx);
    }
  } catch (e) {}
}
window.addEventListener("pointerdown", function(){ whenRunning(function(){}); }, { passive: true });
function tone(ctx, freq, dur, type, gain, delay){
  var t = ctx.currentTime + (delay || 0);
  var osc = ctx.createOscillator();
  var amp = ctx.createGain();
  osc.type = type || "triangle";
  osc.frequency.setValueAtTime(freq, t);
  osc.frequency.exponentialRampToValueAtTime(Math.max(80, freq * 0.55), t + dur);
  amp.gain.setValueAtTime(0.0001, t);
  amp.gain.exponentialRampToValueAtTime(gain, t + 0.012);
  amp.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(amp);
  amp.connect(ctx.destination);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}
function chime(ctx, freq, dur, gain, delay){
  var t = ctx.currentTime + (delay || 0);
  var osc = ctx.createOscillator();
  var amp = ctx.createGain();
  osc.type = "sine";
  osc.frequency.setValueAtTime(freq, t);
  osc.frequency.exponentialRampToValueAtTime(freq * 1.02, t + dur);
  amp.gain.setValueAtTime(0.0001, t);
  amp.gain.exponentialRampToValueAtTime(gain, t + Math.min(0.04, dur * 0.25));
  amp.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(amp);
  amp.connect(ctx.destination);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}
function playKeep(on){
  whenRunning(function(ctx){
    tone(ctx, on ? 740 : 320, 0.09, "triangle", 0.16, 0);
  });
}
function playThrow(){
  whenRunning(function(ctx){
    chime(ctx, 659.25, 0.14, 0.14, 0);
    chime(ctx, 783.99, 0.16, 0.12, 0.05);
    chime(ctx, 1046.5, 0.2, 0.1, 0.1);
  });
}
function playLand(long){
  whenRunning(function(ctx){
    var dur = long ? 0.78 : 0.46;
    chime(ctx, 523.25, dur, 0.13, 0);
    chime(ctx, 659.25, dur + 0.04, 0.12, 0.03);
    chime(ctx, 783.99, dur + 0.08, 0.11, 0.06);
    chime(ctx, 1046.5, long ? 0.7 : 0.42, long ? 0.09 : 0.08, long ? 0.16 : 0.1);
  });
}
function playLandSoon(delay){
  setTimeout(playLand, Math.max(0, delay) * 1000);
}
function deckOffset(host){
  var hand = host.parentElement || host;
  var pile = hand.getBoundingClientRect();
  var rect = host.getBoundingClientRect();
  var originX = pile.left + pile.width * 0.78;
  var originY = pile.bottom + 88;
  return {
    x: originX - (rect.left + rect.width / 2),
    y: originY - (rect.top + rect.height / 2)
  };
}
function finishDeal(host){
  if (!host) return;
  host.classList.remove("dealing");
  host.style.zIndex = "";
  host.style.animationDelay = "";
  host.style.transform = "";
  host.style.removeProperty("--from-x");
  host.style.removeProperty("--from-y");
}
function armDeal(host, order){
  var from = deckOffset(host);
  var delay = (order || 0) * 0.12;
  host.style.setProperty("--from-x", from.x.toFixed(1) + "px");
  host.style.setProperty("--from-y", from.y.toFixed(1) + "px");
  host.style.animationDelay = delay + "s";
  host.style.zIndex = String(10 + (order || 0));
  host.classList.remove("dealing");
  return delay;
}
function startDeal(host, delay, long){
  host.classList.add("dealing");
  setTimeout(function(){ playLand(!!long); }, delay * 1000 + 420);
  setTimeout(function(){ finishDeal(host); }, delay * 1000 + (long ? 980 : 820));
}
function arrive(slot, order){
  var host = slot.el.parentElement;
  if (!host || !slot.card) return;
  var delay = armDeal(host, order);
  requestAnimationFrame(function(){ startDeal(host, delay, false); });
}
function paint(slot){
  var c = slot.card;
  slot.el.style.setProperty("--hue", c.hue);
  slot.el.classList.toggle("is-ura", c.side === "ura");
  slot.el.classList.toggle("is-chaotic", c.side === "chaotic");
  slot.el.classList.toggle("is-omote", c.side === "omote");
  slot.el.classList.toggle("is-custom", !!c.custom);
  slot.el.querySelector(".cat").textContent = c.cat;
  var attr = slot.el.querySelector(".attr");
  attr.textContent = c.name;
  attr.className = "attr" + (c.name.length >= 8 ? " xlong" : c.name.length >= 6 ? " long" : c.name.length === 5 ? " l5" : c.name.length === 4 ? " l4" : "");
  slot.el.querySelector(".group").textContent = c.group;
  var num = slot.el.querySelector(".no");
  if (num) num.textContent = c.custom ? "追加" : "";
  fitCat(slot.el);
  var noted = hasGlossOverride(c.name, c.cat);
  if (noted){
    slot.el.dataset.note = glossNotes[glossKey(c.name, c.cat)];
    slot.el.dataset.noted = "1";
  } else {
    delete slot.el.dataset.note;
    delete slot.el.dataset.noted;
  }
  slot.el.setAttribute("aria-label", c.name + "（" + c.cat + "）" + (slot.keep ? "、キープ中。長押しで補足" : "。タップでキープ、スワイプで引き直し、長押しで補足"));
}
function fitCat(card){
  var cat = card.querySelector(".cat");
  if (!cat) return;
  var size = 11;
  cat.style.fontSize = size + "px";
  var tries = 0;
  function shrink(){
    if (!cat.isConnected) return;
    var box = cat.parentElement;
    if (!box || box.clientWidth < 8){
      if (tries++ < 6) requestAnimationFrame(shrink);
      return;
    }
    var overflow = function(){
      return Math.max(cat.scrollWidth - cat.clientWidth, box.scrollWidth - box.clientWidth);
    };
    while (size > 6.5 && overflow() > 1){
      size -= 0.5;
      cat.style.fontSize = size.toFixed(1) + "px";
    }
  }
  shrink();
}

function pick(excludeIds, count){
  var pool = cards.filter(function(c){ return excludeIds.indexOf(c.id) === -1 && !disabledNames[c.name] && passFacet(c.name, c.cat); });
  for (var i = pool.length - 1; i > 0; i--){
    var j = Math.floor(Math.random() * (i + 1));
    var t = pool[i]; pool[i] = pool[j]; pool[j] = t;
  }
  return pool.slice(0, count);
}

function updateSummary(){
  saveHand();
  window.dispatchEvent(new CustomEvent("attr-kept", { detail: { count: slots.filter(function(s){ return s.keep && s.card; }).length } }));
}

var HAND_KEY = "attr-hand-keeps";
function saveHand(){
  var kept = slots.filter(function(s){ return s.keep && s.card; }).map(function(s){
    return { name: s.card.name, cat: s.card.cat, side: s.card.side };
  });
  try { window.localStorage.setItem(HAND_KEY, JSON.stringify(kept)); } catch (e) {}
}
function loadHand(){
  try {
    var raw = JSON.parse(window.localStorage.getItem(HAND_KEY) || "[]");
    if (!Array.isArray(raw)) return [];
    return raw.filter(function(row){
      return row && typeof row.name === "string" && typeof row.cat === "string" && (row.side === "omote" || row.side === "ura" || row.side === "chaotic");
    }).slice(0, 6);
  } catch (e) { return []; }
}
function restoreHand(){
  var saved = loadHand();
  if (!saved.length) return false;
  var used = {};
  var placed = 0;
  saved.forEach(function(row){
    if (placed >= slots.length) return;
    var card = cards.find(function(c){
      return !used[c.id] && c.name === row.name && c.cat === row.cat && c.side === row.side && !disabledNames[c.name];
    });
    if (!card) return;
    used[card.id] = true;
    var slot = slots[placed];
    slot.card = card;
    slot.keep = true;
    slot.el.setAttribute("aria-pressed", "true");
    paint(slot);
    slot.el.classList.remove("flipped");
    slot.el.parentElement.classList.remove("facedown");
    placed++;
  });
  if (!placed) return false;
  updateSummary();
  return true;
}

function setBusy(v){
  busy = v;
  if (drawBtn) drawBtn.disabled = v;
  Object.keys(modeBtns).forEach(function(key){ modeBtns[key].disabled = v; });
}

function setDrawCount(){
  var el = document.getElementById("drawCount");
  if (el) el.textContent = String(draws);
}
function draw(){
  if (busy) return;
  draws++;
  setDrawCount();
  fill();
  if (window.__attrOnDraw) window.__attrOnDraw();
  else window.__attrDrawsPending = (window.__attrDrawsPending || 0) + 1;
}

var toastTimer = null;
function toast(msg){
  toastEl.textContent = msg;
  toastEl.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(function(){ toastEl.classList.remove("show"); }, 2200);
}

if (drawBtn) drawBtn.addEventListener("click", draw);

var clearKeepBtn = document.getElementById("clearKeepBtn");
if (clearKeepBtn) clearKeepBtn.addEventListener("click", function(){
  slots.forEach(function(s){
    if (s.keep) releaseKeep(s);
    s.el.setAttribute("aria-pressed", "false");
    if (s.card) paint(s);
  });
  updateSummary();
  toast("キープを解除しました");
});

/* 最下部の利用状況に出す数。収録は表・裏・混の合計、追加語は自分の分だけ。
   全員の追加語の数はサーバで数える（共用一覧は500語で切れるため）。 */
function updateCounts(){
  var on = activeList();
  var mine = 0;
  var local = 0;
  SIDES.forEach(function(side){
    customCards[side].forEach(function(c){
      if (!c.shared) local++;
      if (!c.shared || c.mine) mine++;
    });
  });
  function put(id, value){
    var el = document.getElementById(id);
    if (el) el.textContent = value.toLocaleString("ja-JP");
  }
  put("totalCount", on.reduce(function(sum, side){ return sum + SIZE[side]; }, 0));
  put("catCount", on.reduce(function(sum, side){ return sum + DECKS[side].length; }, 0));
  put("mineWords", mine);
  put("localWords", local);
  var row = document.getElementById("localWordsRow");
  if (row) row.hidden = !local;
}
function refreshPools(){
  CARDS = computePools();
  syncPool();
  updateCounts();
}

/* Deck list (follows the current mode; mix shows all three decks, split).
   Each category carries a ＋追加 button that opens an inline form;
   added keywords sit at the end of their category with a delete button. */
function formKey(side, cat){ return side + ":" + cat; }
function openFormState(){
  var form = document.querySelector(".addForm:not([hidden])");
  if (!form) return null;
  var input = form.querySelector("input");
  var note = form.querySelector("textarea");
  var msg = form.querySelector(".addMsg");
  return {
    openKey: form.dataset.key,
    inputValue: input ? input.value : "",
    noteValue: note ? note.value : "",
    message: msg ? msg.textContent : "",
    ok: msg ? msg.classList.contains("ok") : false
  };
}
function closeOtherForms(except){
  document.querySelectorAll(".addForm:not([hidden])").forEach(function(form){
    if (form === except) return;
    form.hidden = true;
    var btn = document.querySelector('.addBtn[data-key="' + form.dataset.key + '"]');
    if (btn){ btn.setAttribute("aria-expanded", "false"); btn.textContent = "＋追加"; }
  });
}
function setFormMessage(form, text, ok){
  var msg = form.querySelector(".addMsg");
  msg.textContent = text;
  msg.classList.toggle("ok", !!ok);
}
function submitCustom(form, side, cat){
  var input = form.querySelector("input");
  var noteInput = form.querySelector("textarea");
  var name = input.value.trim().replace(/\s+/g, " ");
  var note = cleanNote(noteInput ? noteInput.value : "");
  if (!name){
    setFormMessage(form, "キーワードを入力してください。", false);
    input.focus();
    return;
  }
  if (name.length > CUSTOM_MAX_LEN){
    setFormMessage(form, CUSTOM_MAX_LEN + "文字以内で入力してください。", false);
    input.focus();
    return;
  }
  if (isCustomNameTaken(name, customCards)){
    setFormMessage(form, "「" + name + "」は既にあります。別のキーワードを入力してください。", false);
    input.select();
    return;
  }
  var card = makeCustomCard(name, cat, side);
  card.note = note;
  if (note) glossNotes[glossKey(name, cat)] = note;
  customCards[side].push(card);
  var saved = saveCustomCards();
  if (note) saveGlossNotes();
  refreshPools();
  renderDeck({
    openKey: formKey(side, cat),
    inputValue: "",
    noteValue: "",
    message: "「" + name + "」を追加しました。ドローの対象になります。" +
      (saved ? "" : "（保存できなかったため、この画面を閉じると消えます）"),
    ok: true,
    focusInput: true
  });
  toast("「" + name + "」を追加しました");
  window.dispatchEvent(new CustomEvent("attr-custom", { detail: { op: "add", name: name, cat: cat, side: side } }));
}
function findCustom(name){
  var found = null;
  SIDES.forEach(function(side){
    customCards[side].forEach(function(card){
      if (card.name === name) found = card;
    });
  });
  return found;
}
function deleteCustom(side, name){
  var card = findCustom(name);
  if (card && card.shared && card.mine === false){
    toast("ほかの人が追加した語は消せません");
    return;
  }
  if (card && card.shared){
    window.dispatchEvent(new CustomEvent("attr-custom", { detail: { op: "remove", name: name } }));
    return;
  }
  var state = openFormState();
  if (card) delete glossNotes[glossKey(card.name, card.cat)];
  saveGlossNotes();
  customCards[side] = customCards[side].filter(function(c){ return c.name !== name; });
  saveCustomCards();
  refreshPools();
  if (state){ state.message = "「" + name + "」を削除しました。"; state.ok = true; }
  renderDeck(state);
  toast("「" + name + "」を削除しました");
}
function applySharedKeywords(rows){
  var incoming = Array.isArray(rows) ? rows : [];
  var byName = {};
  incoming.forEach(function(row){
    if (!row || typeof row.name !== "string" || !row.name) return;
    if (row.side !== "omote" && row.side !== "ura" && row.side !== "chaotic") return;
    if (EXISTING_NAMES[row.name]) return;
    byName[row.name] = row;
  });
  SIDES.forEach(function(side){
    customCards[side] = customCards[side].filter(function(card){
      if (!card.shared) return !byName[card.name];
      return !!byName[card.name];
    });
  });
  Object.keys(byName).forEach(function(name){
    var row = byName[name];
    var card = findCustom(name);
    if (!card){
      card = makeCustomCard(name, row.cat, row.side);
      customCards[row.side].push(card);
    }
    card.cat = typeof row.cat === "string" && row.cat ? row.cat : card.cat;
    card.shared = true;
    card.mine = !!row.mine;
    if (card.side !== row.side){
      customCards[card.side] = customCards[card.side].filter(function(c){ return c.name !== name; });
      card.side = row.side;
      card.id = "custom-" + row.side + "-" + encodeURIComponent(name);
      customCards[row.side].push(card);
    }
  });
  saveCustomCards();
  refreshPools();
  renderDeck(openFormState());
}
window.__attrApplyShared = applySharedKeywords;
window.__attrUnsharedCustoms = function(){
  var list = [];
  SIDES.forEach(function(side){
    customCards[side].forEach(function(card){
      if (!card.shared) list.push({ name: card.name, cat: card.cat, side: side });
    });
  });
  return list;
};
var deckSort = "cat";
var listQuery = "";
var customOnly = false;
var facetGender = { f: true, m: true, x: true };
var facetBody = { human: true, inhuman: true };
var facetKind = { look: true, mind: true, bond: true, job: true, power: true };
var FEMALE = {};
var MALE = {};
var ANDRO = {};
[
  "妹","姉","お嬢様","義妹","義姉","メイド","巫女","魔女","サキュバス","アルラウネ","ですわ口調","ボクっ娘","俺っ娘","ボーイッシュ","男装","雪女","眠り姫","悪役令嬢","モブ令嬢","正ヒロイン","侯爵令嬢","王女","戦乙女","魔法少女","魔法少女衣装","変身ヒロイン","魔女ローブ","悪の女幹部","JK","JD","スク水","ブルマ","看板娘","町娘","舞妓","女武者","巨乳","貧乳","微乳","普乳","女騎士","少女声","お嬢様口調","ヒロイン","受付嬢","母親","娘","祖母","叔母","男装麗人","悪女","姉御","女王様","花魁","白拍子","人妻","巫女装束","モダンガール","ウェイトレス","戦闘メイド","残念美人","オカン","キャバ嬢","ホステス","港区女子","遊女","芸者","魔性の女","美魔女","熟女","くノ一","スケバン","傾国","高嶺の花","ファム・ファタール","負けヒロイン","チョロイン","おもしれー女","夢女子","腐女子","こじらせ女子"
].forEach(function(name){ FEMALE[name] = true; });
[
  "王子","武士","浪人","執事","学ラン","少年声","父親","息子","祖父","叔父","インキュバス","色男","兄貴","神父服","モダンボーイ","女装","スパダリ","オラオラ系","俺様","チャラ男","イケおじ","こどおじ","ギャル男","ホスト","番長","枯れオジ","雄っぱい","黒服","ガンマン","保安官","沼男","ダメンズ","クズ男","ヒモ","本命童貞","ロールキャベツ男子","女衒"
].forEach(function(name){ MALE[name] = true; });
["おとこの娘","オネエ","中性","バ美肉"].forEach(function(name){ ANDRO[name] = true; });
var INHUMAN = {};
["種族","人外パーツ","怪異・ホラー","神話・童話","翼・角・尾","変異"].forEach(function(cat){ INHUMAN[cat] = true; });
var KINDS = {
  look: {},
  mind: {},
  bond: {},
  job: {},
  power: {}
};
[
  "髪","目","顔・表情","体格・肌","フェチ","界隈系","パンク・ストリート","きれいめ・モード","メイク・飾り","衣装の記号","制服・運動着","特別な服","民族衣装","着こなし","象徴の装い","小物・装備","オタク道具","足元","種族","人外パーツ","怪異・ホラー","神話・童話","翼・角・尾","大人の色気","装い","接触","香り・花・石","ゴシック","サイバー","スチーム","宗教衣","軍装・騎士","仮面","傷・欠損","人形"
].forEach(function(cat){ KINDS.look[cat] = true; });
[
  "性格","デレ","拗らせ・恋","ギャップ・弱点","得意・技能","オーラ・主義","オタク略語","ネットミーム","日常・体質","仕草","声","口調","方言","生い立ち・動機","恋愛タイプ","魔性","誘い","余裕","執着・依存","支配","服従","甘え","尽くし","強がり","背徳","視線・所作","声色","酒・夜食","夜型・朝","金・嗜好","収集","混沌の役","食べ物・飲み物","夜の過ごし方","街・移動","季節・月・動物"
].forEach(function(cat){ KINDS.mind[cat] = true; });
[
  "一人称・呼び方","関係","相棒","家族","年齢・性別","生活圏","物語の役","訳アリ","間柄","戸籍","暮らし","連絡・写真"
].forEach(function(cat){ KINDS.bond[cat] = true; });
[
  "オタク趣味","日常の趣味","学校","学びの場","部活","競技","職業","創作・バンド","裏稼業・不良","定番の職","バトル職","歴史・時代","ファンタジー","夜の街","見世物・劇場","境界の職業"
].forEach(function(cat){ KINDS.job[cat] = true; });
[
  "武器","物語の核","能力・魔術","魔法少女","メカ","コズミックホラー","怪談・都市伝説","狂気・実験","カルト・禁忌","呪い・運命","炎・氷・雷","影・鏡・夢","血・不死","時空・召喚","治癒・毒","魅了・精神","感覚・物理","神・天使・悪魔","天候使い","塔・廃墟・迷宮","深海・宇宙","庭・標本","香と煙","街・学校の裏","異界の食卓","カオスの花","色・音・しるし"
].forEach(function(cat){ KINDS.power[cat] = true; });
var keepCounts = {};
var minusCounts = {};
var DISABLED_KEY = "attr-disabled-v1";
var disabledNames = {};
function loadDisabled(){
  try {
    var raw = JSON.parse(window.localStorage.getItem(DISABLED_KEY) || "[]");
    if (!Array.isArray(raw)) return;
    raw.forEach(function(name){
      if (typeof name === "string" && name) disabledNames[name] = true;
    });
  } catch (e) {}
}
function saveDisabled(){
  try { window.localStorage.setItem(DISABLED_KEY, JSON.stringify(Object.keys(disabledNames))); } catch (e) {}
}
loadDisabled();
function toggleTerm(name){
  if (disabledNames[name]){
    delete disabledNames[name];
    saveDisabled();
    window.dispatchEvent(new CustomEvent("attr-minus", { detail: { name: name, off: false } }));
    renderDeck(openFormState());
    return;
  }
  disabledNames[name] = true;
  saveDisabled();
  var dropped = false;
  slots.forEach(function(s){
    if (s.card && s.card.name === name){
      releaseKeep(s);
      s.card = null;
      s.el.setAttribute("aria-pressed", "false");
      dropped = true;
    }
  });
  window.dispatchEvent(new CustomEvent("attr-minus", { detail: { name: name, off: true } }));
  renderDeck(openFormState());
  if (dropped) fill();
}
window.__attrSetCounts = function(keeps, minuses){
  if (keeps) keepCounts = keeps;
  if (minuses) minusCounts = minuses;
  renderDeck(openFormState());
};
window.__attrSetDeckSort = function(next, counts, minuses){
  deckSort = next === "keep" ? "keep" : "cat";
  if (counts) keepCounts = counts;
  if (minuses) minusCounts = minuses;
  renderDeck(openFormState());
};

function termChip(name, cat, side, custom){
  var chip = document.createElement("span");
  chip.className = "chip" + (custom ? " customChip" : "") + (disabledNames[name] ? " is-off" : "");
  chip.dataset.name = name;
  chip.dataset.cat = cat;
  chip.dataset.side = side;
  chip.dataset.count = String(keepCounts[name] || 0);
  if (echoCard && echoCard.name === name && echoCard.cat === cat && echoCard.side === side) chip.classList.add("is-echo");
  if (custom){
    var badge = document.createElement("span");
    badge.className = "addBadge";
    badge.textContent = "追加";
    chip.appendChild(badge);
  }
  var toggle = document.createElement("button");
  toggle.type = "button";
  toggle.className = "chipToggle";
  toggle.textContent = name;
  var off = !!disabledNames[name];
  toggle.setAttribute("aria-pressed", String(off));
  toggle.setAttribute("aria-label", name + (off ? "、無効。タップで有効に戻す" : "、有効。タップで無効にする") + "。ダブルタップで引き直しにセット");
  var taps = 0;
  var tapTimer = 0;
  toggle.addEventListener("click", function(e){
    e.preventDefault();
    taps++;
    clearTimeout(tapTimer);
    if (taps >= 2){
      taps = 0;
      armEcho(name, cat, side);
      return;
    }
    tapTimer = setTimeout(function(){
      taps = 0;
      toggleTerm(name);
    }, 320);
  });
  chip.appendChild(toggle);
  var count = keepCounts[name] || 0;
  if (deckSort === "keep" && count){
    var keepMark = document.createElement("span");
    keepMark.className = "keepCount";
    keepMark.textContent = String(count);
    chip.appendChild(keepMark);
  }
  var minus = minusCounts[name] || 0;
  if (minus){
    var minusMark = document.createElement("span");
    minusMark.className = "minusCount";
    minusMark.textContent = "-" + minus;
    chip.appendChild(minusMark);
  }
  return chip;
}

function queryText(){ return listQuery.trim().toLowerCase(); }
function queryHit(text){
  var q = queryText();
  return !q || String(text).toLowerCase().indexOf(q) !== -1;
}
function passState(){
  return true;
}
function allOn(map){
  return Object.keys(map).every(function(key){ return map[key]; });
}
function passGender(name){
  if (allOn(facetGender)) return true;
  var g = FEMALE[name] ? "f" : MALE[name] ? "m" : ANDRO[name] ? "x" : "";
  if (!g) return true;
  return !!facetGender[g];
}
function passBody(cat){
  if (allOn(facetBody)) return true;
  return !!facetBody[INHUMAN[cat] ? "inhuman" : "human"];
}
function passKind(cat){
  if (allOn(facetKind)) return true;
  var listed = false;
  var open = false;
  Object.keys(facetKind).forEach(function(key){
    if (!KINDS[key][cat]) return;
    listed = true;
    if (facetKind[key]) open = true;
  });
  return listed && open;
}
function passFacet(name, cat){
  return passGender(name) && passBody(cat) && passKind(cat);
}
function filteringList(){ return !!(queryText() || customOnly || !allOn(facetGender) || !allOn(facetBody) || !allOn(facetKind)); }

function appendDeck(deck, data, side, opts){
  var hues = SIDE_HUES[side];
  var start = 1;
  var rows = data.map(function(row){ return { cat: row[0], names: row[1].split("、") }; });
  /* Categories renamed/removed by a deck revision still show any
     keywords the user added under the old name, after the deck. */
  var seenCats = {};
  rows.forEach(function(r){ seenCats[r.cat] = true; });
  customCards[side].forEach(function(c){
    if (seenCats[c.cat]) return;
    seenCats[c.cat] = true;
    rows.push({ cat: c.cat, names: [] });
  });
  if (deckSort === "keep"){
    rows.sort(function(a, b){
      function score(row){
        return row.names.reduce(function(sum, name){ return sum + (keepCounts[name] || 0); }, 0);
      }
      return score(b) - score(a);
    });
  }
  rows.forEach(function(row, ci){
    var cat = row.cat;
    var key = formKey(side, cat);
    var baseNames = row.names.slice();
    var customHere = customCards[side].filter(function(c){ return c.cat === cat; });
    var catHit = queryHit(cat);
    var names = baseNames.filter(function(n){ return !customOnly && passState(n) && passFacet(n, cat) && (catHit || queryHit(n)); });
    customHere = customHere.filter(function(c){ return passState(c.name) && passFacet(c.name, cat) && (catHit || queryHit(c.name)); });
    if (!names.length && !customHere.length) return;
    if (deckSort === "keep"){
      names.sort(function(a, b){
        var diff = (keepCounts[b] || 0) - (keepCounts[a] || 0);
        if (diff) return diff;
        return a < b ? -1 : a > b ? 1 : 0;
      });
    }
    var range = filteringList()
      ? (names.length + customHere.length) + "語" + (customOnly && baseNames.length ? "・収録もある" : "")
      : !baseNames.length ? "追加キーワード"
      : side === "omote" ? "No." + pad(start) + "–" + pad(start + baseNames.length - 1)
      : SIDE_LABEL[side] + start + "–" + SIDE_LABEL[side] + (start + baseNames.length - 1);
    var div = document.createElement("div");
    div.style.setProperty("--hue", hues[ci % hues.length]);

    var head = document.createElement("div");
    head.className = "catHead";
    var h3 = document.createElement("h3");
    h3.innerHTML = esc(cat) + "<span>" + range + "</span>";
    var addBtn = document.createElement("button");
    addBtn.type = "button";
    addBtn.className = "addBtn";
    addBtn.dataset.key = key;
    addBtn.textContent = "＋追加";
    addBtn.setAttribute("aria-expanded", "false");
    addBtn.setAttribute("aria-label", "カテゴリ「" + cat + "」にキーワードを追加");
    head.appendChild(h3);
    var bulkOn = document.createElement("button");
    bulkOn.type = "button";
    bulkOn.className = "catBulk";
    bulkOn.textContent = "全部有効";
    bulkOn.setAttribute("aria-label", "カテゴリ「" + cat + "」を全部有効");
    bulkOn.addEventListener("click", function(){ bulkNames(namesInCategory(side, cat), true); });
    var bulkOff = document.createElement("button");
    bulkOff.type = "button";
    bulkOff.className = "catBulk";
    bulkOff.textContent = "全部無効";
    bulkOff.setAttribute("aria-label", "カテゴリ「" + cat + "」を全部無効");
    bulkOff.addEventListener("click", function(){ bulkNames(namesInCategory(side, cat), false); });
    head.appendChild(bulkOn);
    head.appendChild(bulkOff);
    head.appendChild(addBtn);
    div.appendChild(head);

    var chips = document.createElement("div");
    chips.className = "chips";
    names.forEach(function(n){
      chips.appendChild(termChip(n, cat, side, false));
    });
    customHere.forEach(function(c){
      var chip = termChip(c.name, cat, side, true);
      if (c.mine !== false){
        var del = document.createElement("button");
        del.type = "button";
        del.className = "delBtn";
        del.textContent = "×";
        del.setAttribute("aria-label", "追加キーワード「" + c.name + "」を削除");
        del.addEventListener("click", function(){ deleteCustom(side, c.name); });
        chip.appendChild(del);
      }
      chips.appendChild(chip);
    });
    if (deckSort === "keep"){
      Array.prototype.slice.call(chips.children).sort(function(a, b){
        return (Number(b.dataset.count) || 0) - (Number(a.dataset.count) || 0);
      }).forEach(function(el){ chips.appendChild(el); });
    }
    div.appendChild(chips);

    var form = document.createElement("form");
    form.className = "addForm";
    form.dataset.key = key;
    form.hidden = true;
    var input = document.createElement("input");
    input.type = "text";
    input.maxLength = CUSTOM_MAX_LEN;
    input.placeholder = "新しいキーワードを入力";
    input.setAttribute("aria-label", "カテゴリ「" + cat + "」に追加するキーワード");
    input.autocomplete = "off";
    var note = document.createElement("textarea");
    note.maxLength = NOTE_MAX;
    note.rows = 2;
    note.placeholder = "補足。なくてもよい";
    note.setAttribute("aria-label", "「" + cat + "」に追加する言葉の補足");
    var submit = document.createElement("button");
    submit.type = "submit";
    submit.className = "addSubmit";
    submit.textContent = "追加する";
    var msg = document.createElement("p");
    msg.className = "addMsg";
    msg.setAttribute("aria-live", "polite");
    form.appendChild(input);
    form.appendChild(note);
    form.appendChild(submit);
    form.appendChild(msg);
    form.addEventListener("submit", function(ev){
      ev.preventDefault();
      submitCustom(form, side, cat);
    });
    div.appendChild(form);

    addBtn.addEventListener("click", function(){
      var opening = form.hidden;
      closeOtherForms(form);
      form.hidden = !opening;
      addBtn.setAttribute("aria-expanded", String(opening));
      addBtn.textContent = opening ? "−閉じる" : "＋追加";
      if (opening) input.focus();
    });

    if (opts && opts.openKey === key){
      form.hidden = false;
      addBtn.setAttribute("aria-expanded", "true");
      addBtn.textContent = "−閉じる";
      input.value = opts.inputValue || "";
      note.value = opts.noteValue || "";
      if (opts.message) setFormMessage(form, opts.message, opts.ok);
      if (opts.focusInput) setTimeout(function(){ input.focus(); }, 0);
    }

    deck.appendChild(div);
    start += baseNames.length;
  });
}
function appendDeckHeading(deck, title){
  var h = document.createElement("h2");
  h.textContent = title;
  deck.appendChild(h);
}
function sideName(side){
  return side === "chaotic" ? "カオティック" : SIDE_LABEL[side];
}
function renderBreakdown(on){
  var list = document.getElementById("deckBreak");
  if (!list) return;
  list.replaceChildren();
  on.forEach(function(side){
    var li = document.createElement("li");
    var name = document.createElement("span");
    name.textContent = sideName(side);
    var count = document.createElement("b");
    var extra = customCards[side].length;
    count.textContent = String(SIZE[side]) + (extra ? "＋" + extra : "");
    li.appendChild(name);
    li.appendChild(count);
    list.appendChild(li);
  });
  if (on.length > 1){
    var total = document.createElement("li");
    total.className = "total";
    var name = document.createElement("span");
    name.textContent = "全体";
    var count = document.createElement("b");
    var base = on.reduce(function(sum, side){ return sum + SIZE[side]; }, 0);
    var extra = on.reduce(function(sum, side){ return sum + customCards[side].length; }, 0);
    count.textContent = String(base) + (extra ? "＋" + extra : "");
    total.appendChild(name);
    total.appendChild(count);
    list.appendChild(total);
  }
}
function countTerms(){
  var onN = 0;
  var offN = 0;
  activeList().forEach(function(side){
    DECKS[side].forEach(function(row){
      String(row[1] || "").split("、").forEach(function(name){
        name = name.trim();
        if (!name) return;
        if (disabledNames[name]) offN++;
        else onN++;
      });
    });
    customCards[side].forEach(function(card){
      if (!card.name) return;
      if (disabledNames[card.name]) offN++;
      else onN++;
    });
  });
  var onEl = document.getElementById("termOnCount");
  var offEl = document.getElementById("termOffCount");
  if (onEl) onEl.textContent = String(onN);
  if (offEl) offEl.textContent = String(offN);
}
function renderDeck(opts){
  countTerms();
  var deck = document.getElementById("deck");
  deck.innerHTML = "";
  var on = activeList();
  renderBreakdown(on);
  on.forEach(function(side){
    if (on.length > 1) appendDeckHeading(deck, sideName(side) + "デッキ");
    appendDeck(deck, DECKS[side], side, opts);
  });
  if (!deck.querySelector(".catHead")){
    var empty = document.createElement("p");
    empty.className = "deckEmpty";
    empty.textContent = "該当する用語はありません";
    deck.appendChild(empty);
  }
}

function releaseKeep(slot){
  if (!slot.keep || !slot.card){
    slot.keep = false;
    return;
  }
  var name = slot.card.name;
  slot.keep = false;
  var still = slots.some(function(s){ return s !== slot && s.keep && s.card && s.card.name === name; });
  if (!still){
    window.dispatchEvent(new CustomEvent("attr-keep", { detail: { name: name, on: false } }));
  }
}
function fill(onlyEmpty){
  var exclude = slots.filter(function(s){
    return onlyEmpty ? s.card : s.keep && s.card;
  }).map(function(s){ return s.card.id; });
  var targets = slots.filter(function(s){
    return onlyEmpty ? !s.card : !(s.keep && s.card);
  });
  if (!targets.length){
    updateSummary();
    return;
  }
  var fresh = pick(exclude, targets.length);
  targets.forEach(function(slot, i){
    if (!opened) slot.el.parentElement.classList.add("facedown");
    slot.card = fresh[i] || null;
    if (!slot.card){
      slot.el.classList.add("flipped");
      return;
    }
    paint(slot);
    slot.el.classList.remove("flipped");
  });
  if (!opened) showOpening();
  updateSummary();
}

function sideSnapshot(){
  return { omote: !!activeSides.omote, ura: !!activeSides.ura, chaotic: !!activeSides.chaotic };
}
function toggleSide(side){
  if (busy) return null;
  if (activeSides[side] && activeList().length === 1){
    toast("どれか一つはオンにしてください");
    return null;
  }
  activeSides[side] = !activeSides[side];
  syncPool();
  var dropped = dropBlocked(true);
  updateCounts();
  renderDeck();
  if (dropped) fill(true);
  return sideSnapshot();
}
function allSidesOn(){
  if (busy) return null;
  activeSides.omote = true;
  activeSides.ura = true;
  activeSides.chaotic = true;
  syncPool();
  updateCounts();
  renderDeck();
  fill();
  return sideSnapshot();
}
window.__attrSides = sideSnapshot;
window.__attrToggleSide = toggleSide;
window.__attrAllSides = allSidesOn;
window.__attrToast = function(message){ toast(message); };
function namesInCategory(side, cat){
  var names = [];
  var seen = {};
  DECKS[side].forEach(function(row){
    if (row[0] !== cat) return;
    row[1].split("、").forEach(function(name){
      if (seen[name]) return;
      seen[name] = true;
      names.push(name);
    });
  });
  customCards[side].forEach(function(card){
    if (card.cat !== cat || seen[card.name]) return;
    seen[card.name] = true;
    names.push(card.name);
  });
  return names;
}
function dropBlocked(protectKeep){
  var dropped = false;
  slots.forEach(function(s){
    if (!s.card) return;
    if (activeSides[s.card.side] && !disabledNames[s.card.name] && passFacet(s.card.name, s.card.cat)) return;
    if (protectKeep && s.keep) return;
    releaseKeep(s);
    s.card = null;
    s.el.setAttribute("aria-pressed", "false");
    dropped = true;
  });
  return dropped;
}
function commitBulk(names, turnOn){
  if (!names.length){
    toast(turnOn ? "無効の用語はありません" : "有効な用語はありません");
    return [];
  }
  if (names.length > 200){
    toast("200語までです。検索で絞ってから一括にしてください");
    return [];
  }
  names.forEach(function(name){
    if (turnOn) delete disabledNames[name];
    else disabledNames[name] = true;
  });
  saveDisabled();
  var dropped = dropBlocked();
  renderDeck(openFormState());
  if (dropped) fill();
  window.dispatchEvent(new CustomEvent("attr-bulk", { detail: { names: names, off: !turnOn } }));
  return names;
}
function bulkNames(allNames, turnOn){
  return commitBulk(allNames.filter(function(name){ return turnOn ? !!disabledNames[name] : !disabledNames[name]; }), turnOn);
}
function applyToggleMap(target, next, keys){
  if (!next) return;
  keys.forEach(function(key){
    if (typeof next[key] === "boolean") target[key] = next[key];
  });
}
window.__attrSetFacets = function(gender, body, kind){
  applyToggleMap(facetGender, gender, ["f", "m", "x"]);
  applyToggleMap(facetBody, body, ["human", "inhuman"]);
  applyToggleMap(facetKind, kind, ["look", "mind", "bond", "job", "power"]);
  var dropped = dropBlocked(true);
  renderDeck(openFormState());
  if (dropped) fill(true);
};
window.__attrSetListFilter = function(query){
  listQuery = String(query || "");
  renderDeck(openFormState());
};
window.__attrSetCustomOnly = function(on){
  customOnly = !!on;
  renderDeck(openFormState());
};

buildSlots();
updateCounts();
renderDeck();
restoreHand();
document.body.classList.add("hand-awaiting");
showOpening();
var echoBtn = document.getElementById("echo");
if (echoBtn) echoBtn.addEventListener("click", restoreEcho);
var cutBtn = document.getElementById("cutPrompt");
if (cutBtn) cutBtn.addEventListener("click", function(){ cutDeck(); });
var chargeWanted = false;
var chargeNodes = null;
var chargeTimer = 0;
function stopChargeNodes(){
  if (chargeTimer){
    clearTimeout(chargeTimer);
    chargeTimer = 0;
  }
  if (!chargeNodes) return;
  var nodes = chargeNodes;
  chargeNodes = null;
  try { if (nodes.raf) cancelAnimationFrame(nodes.raf); } catch (e) {}
  try { if (nodes.unbind) nodes.unbind(); } catch (e) {}
  try {
    var t = nodes.ctx.currentTime;
    if (nodes.amp){
      nodes.amp.gain.cancelScheduledValues(t);
      nodes.amp.gain.setValueAtTime(0.02, t);
      nodes.amp.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
    }
    [nodes.osc, nodes.src].concat(nodes.extra || []).forEach(function(osc){
      if (!osc || !osc.stop) return;
      try { osc.stop(t + 0.2); } catch (err) {}
    });
  } catch (e) {}
}
function stopCharge(){
  chargeWanted = false;
  stopChargeNodes();
}
function chimeTo(ctx, dest, freq, dur, gain, delay){
  var t = ctx.currentTime + (delay || 0);
  var osc = ctx.createOscillator();
  var amp = ctx.createGain();
  osc.type = "sine";
  osc.frequency.setValueAtTime(freq, t);
  amp.gain.setValueAtTime(0.0001, t);
  amp.gain.exponentialRampToValueAtTime(gain, t + 0.018);
  amp.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(amp);
  amp.connect(dest);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}
function grooveBuffer(ctx, image){
  var sr = ctx.sampleRate;
  var bpm = image ? 96 : 108;
  var beat = 60 / bpm;
  var bar = beat * 4;
  var n = Math.floor(sr * bar);
  var buf = ctx.createBuffer(2, n, sr);
  var d = buf.getChannelData(0);
  function at(time, fn, len){
    var i0 = Math.max(0, Math.floor(time * sr));
    var i1 = Math.min(n, i0 + Math.floor(len * sr));
    for (var i = i0; i < i1; i++) fn((i - i0) / sr, i);
  }
  function kick(b){
    at(beat * b, function(t, i){
      var f = 118 * Math.exp(-t * 22) + 42;
      d[i] += Math.sin(2 * Math.PI * f * t) * Math.exp(-t * 8) * 0.82;
      d[i] += (Math.random() * 2 - 1) * Math.exp(-t * 70) * 0.28;
    }, 0.22);
  }
  function snare(b){
    at(beat * b, function(t, i){
      var noise = Math.random() * 2 - 1;
      var body = Math.sin(2 * Math.PI * 220 * t) * Math.exp(-t * 18);
      d[i] += (noise * 0.62 + body) * Math.exp(-t * 12) * 0.38;
    }, 0.12);
  }
  function hat(b, open){
    at(beat * b, function(t, i){
      d[i] += (Math.random() * 2 - 1) * Math.exp(-t * (open ? 14 : 55)) * (open ? 0.1 : 0.07);
      d[i] += Math.sin(2 * Math.PI * 1680 * t) * Math.exp(-t * 36) * 0.08;
    }, open ? 0.09 : 0.03);
  }
  function stab(b){
    var freqs = image ? [174.61, 261.63] : [220, 329.63];
    at(beat * b, function(t, i){
      var s = Math.sin(2 * Math.PI * freqs[0] * t) + Math.sin(2 * Math.PI * (freqs[1] + 2) * t);
      d[i] += s * 0.5 * Math.exp(-t * 11) * 0.34;
    }, 0.18);
  }
  kick(0);
  kick(2);
  snare(1);
  snare(3);
  hat(0.5, false);
  hat(1.5, false);
  hat(2.5, false);
  hat(3.5, true);
  stab(0);
  stab(2.75);
  for (var i = 0; i < n; i++) d[i] += (Math.random() * 2 - 1) * 0.01;
  var peak = 0;
  for (var j = 0; j < n; j++) peak = Math.max(peak, Math.abs(d[j]));
  var gain = peak > 0.9 ? 0.88 / peak : 1;
  var right = buf.getChannelData(1);
  for (var p = 0; p < n; p++){
    d[p] *= gain;
    right[p] = d[p];
  }
  var back = ctx.createBuffer(2, n, sr);
  for (var c = 0; c < 2; c++){
    var from = buf.getChannelData(c);
    var to = back.getChannelData(c);
    for (var i = 0; i < n; i++) to[i] = from[n - 1 - i];
  }
  return { buffer: buf, back: back, bar: bar, dur: buf.duration };
}
function playCharge(image){
  stopChargeNodes();
  chargeWanted = true;
  whenRunning(function(ctx){
    if (!chargeWanted) return;
    var groove = grooveBuffer(ctx, image);
    var master = ctx.createGain();
    master.gain.setValueAtTime(0.5, ctx.currentTime);
    master.connect(ctx.destination);
    var src = ctx.createBufferSource();
    src.buffer = groove.buffer;
    src.loop = true;
    src.playbackRate.value = 1;
    src.connect(master);
    src.start();
    var rate = 1;
    var motor = 1;
    var angle = 0;
    var pos = 0;
    var scratching = false;
    var tracking = false;
    var held = false;
    var shortLoop = false;
    var playDir = 1;
    var holdTimer = 0;
    var lastNow = performance.now();
    var nodes = { osc: null, src: src, amp: master, ctx: ctx, extra: [], raf: 0, unbind: null };
    chargeNodes = nodes;
    function loopLen(){
      return shortLoop ? groove.dur / 4 : groove.dur;
    }
    function startAt(forwardPos, direction){
      var prev = src;
      var len = loopLen();
      var fp = ((forwardPos % len) + len) % len;
      var next = ctx.createBufferSource();
      var loopStart = 0;
      var loopEnd = len;
      var offset = fp;
      if (direction < 0){
        loopStart = shortLoop ? groove.dur - len : 0;
        loopEnd = groove.dur;
        offset = groove.dur - fp;
      }
      offset = Math.max(loopStart, Math.min(offset, loopEnd - 0.02));
      next.buffer = direction < 0 ? groove.back : groove.buffer;
      next.loop = true;
      next.loopStart = loopStart;
      next.loopEnd = loopEnd;
      next.playbackRate.value = 1;
      next.connect(master);
      try { next.start(ctx.currentTime, offset); } catch (err) { return; }
      src = next;
      nodes.src = next;
      playDir = direction;
      pos = fp;
      try { prev.stop(); } catch (err) {}
    }
    function spin(){
      if (!chargeWanted || chargeNodes !== nodes) return;
      var now = performance.now();
      var dt = Math.min(0.05, (now - lastNow) / 1000);
      lastNow = now;
      if (!scratching){
        var follow = motor === 0 ? 8 : 2.2;
        rate += (motor - rate) * (1 - Math.exp(-dt * follow));
      }
      var shaped = Math.max(-3.2, Math.min(3.2, rate));
      if (!scratching) angle += shaped * (Math.PI * 2) / groove.bar * dt;
      var len = loopLen();
      pos += shaped * dt;
      pos = ((pos % len) + len) % len;
      var wantDir = playDir;
      if (shaped < -0.08) wantDir = -1;
      else if (shaped > 0.08) wantDir = 1;
      if (wantDir !== playDir) startAt(pos, wantDir);
      var audible = Math.abs(shaped) < 0.04 ? 0 : 0.5;
      try {
        src.playbackRate.setValueAtTime(Math.max(0.02, Math.abs(shaped)), ctx.currentTime);
        master.gain.setTargetAtTime(audible, ctx.currentTime, 0.03);
      } catch (err) {}
      var deg = angle * 180 / Math.PI;
      var seal = document.querySelector(".gachaVeil .seal");
      if (seal){
        seal.querySelectorAll(".platter, .sealRing, .sparks").forEach(function(el){
          el.style.transform = "rotate(" + deg + "deg)";
        });
      }
      nodes.raf = requestAnimationFrame(spin);
    }
    function bind(){
      var seal = document.querySelector(".gachaVeil .seal");
      if (!seal || !chargeWanted || chargeNodes !== nodes){
        if (chargeWanted && chargeNodes === nodes) requestAnimationFrame(bind);
        return;
      }
      seal.classList.add("decking");
      var lastA = 0;
      var lastT = 0;
      var moved = 0;
      function point(e){
        var r = seal.getBoundingClientRect();
        return Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2));
      }
      function wrap(d){
        while (d > Math.PI) d -= Math.PI * 2;
        while (d < -Math.PI) d += Math.PI * 2;
        return d;
      }
      function down(e){
        if (e.target && e.target.closest && e.target.closest(".manaWell")) return;
        tracking = true;
        scratching = false;
        held = false;
        lastA = point(e);
        lastT = performance.now();
        moved = 0;
        clearTimeout(holdTimer);
        holdTimer = setTimeout(function(){
          if (!tracking || moved >= 0.18) return;
          held = true;
          scratching = false;
          motor = 0;
        }, 460);
        try { seal.setPointerCapture(e.pointerId); } catch (err) {}
      }
      function move(e){
        if (!tracking) return;
        var a = point(e);
        var now = performance.now();
        var dt = Math.max(0.016, (now - lastT) / 1000);
        var d = wrap(a - lastA);
        moved += Math.abs(d);
        if (moved >= 0.18){
          scratching = true;
          clearTimeout(holdTimer);
          rate = d / dt / (Math.PI * 2) * groove.bar;
          angle += d;
        }
        lastA = a;
        lastT = now;
      }
      function up(){
        if (!tracking) return;
        tracking = false;
        scratching = false;
        clearTimeout(holdTimer);
        if (held){
          motor = 0;
          return;
        }
        if (moved < 0.18){
          shortLoop = !shortLoop;
          seal.classList.toggle("short", shortLoop);
          if (motor === 0) motor = 1;
          pos = pos % loopLen();
          startAt(pos, 1);
          return;
        }
        motor = 1;
      }
      seal.addEventListener("pointerdown", down);
      seal.addEventListener("pointermove", move);
      seal.addEventListener("pointerup", up);
      seal.addEventListener("pointercancel", up);
      nodes.unbind = function(){
        clearTimeout(holdTimer);
        seal.classList.remove("decking");
        seal.classList.remove("short");
        seal.querySelectorAll(".platter, .sealRing, .sparks").forEach(function(el){
          el.style.transform = "";
        });
        seal.removeEventListener("pointerdown", down);
        seal.removeEventListener("pointermove", move);
        seal.removeEventListener("pointerup", up);
        seal.removeEventListener("pointercancel", up);
      };
    }
    bind();
    nodes.raf = requestAnimationFrame(spin);
  });
}
function pluck(ctx, dest, freq, dur, gain, delay){
  var t = ctx.currentTime + (delay || 0);
  var osc = ctx.createOscillator();
  var filter = ctx.createBiquadFilter();
  var amp = ctx.createGain();
  osc.type = "sine";
  osc.frequency.setValueAtTime(freq, t);
  filter.type = "lowpass";
  filter.frequency.setValueAtTime(Math.max(240, freq * 4), t);
  filter.frequency.exponentialRampToValueAtTime(Math.max(90, freq * 1.2), t + dur);
  amp.gain.setValueAtTime(0.0001, t);
  amp.gain.exponentialRampToValueAtTime(gain, t + 0.012);
  amp.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(filter);
  filter.connect(amp);
  amp.connect(dest);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}
function playReveal(image){
  stopCharge();
  whenRunning(function(ctx){
    var notes = image
      ? [392, 493.88, 587.33, 783.99, 987.77, 1174.66, 1567.98]
      : [523.25, 659.25, 783.99, 1046.5, 1318.51];
    notes.forEach(function(freq, index){
      chime(ctx, freq, image ? 0.72 : 0.5, image ? 0.14 : 0.11, 0.16 + index * 0.09);
    });
    chime(ctx, image ? 1975.53 : 1567.98, 0.4, 0.08, 0.16 + notes.length * 0.09);
  });
}
var glyphGate = 0;
window.addEventListener("attr-glyph", function(e){
  whenRunning(function(ctx){
    var now = ctx.currentTime;
    if (now < glyphGate) return;
    glyphGate = now + 0.02;
    var i = (e.detail && e.detail.i) || 0;
    chime(ctx, 740 + (i % 5) * 48, 0.05, 0.05, 0);
  });
});
window.addEventListener("attr-reveal", function(e){
  var kind = e.detail && e.detail.kind;
  if (kind === "start-image") playCharge(true);
  else if (kind === "start-text") playCharge(false);
  else if (kind === "image") playReveal(true);
  else if (kind === "text") playReveal(false);
  else if (kind === "tap") whenRunning(function(ctx){
    chime(ctx, 784, 0.12, 0.08, 0);
    chime(ctx, 1174.66, 0.18, 0.06, 0.05);
  });
  else stopCharge();
});
}
