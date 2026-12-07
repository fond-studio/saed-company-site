/* كل المحتوى هنا. عدّل الملف ده بس لما حاجة تتغير. */
var COMPANY = {
  rules: [
    "تقرير واحد كل ليلة",
    "مقياس واحد لكل حساب، ومراجعة كل أسبوع",
    "كل شغل محفوظ بمصدره",
    "أي تحذير من منصة يوقف النشر فورًا"
  ],
  stages: [
    ["١", "استلام الحساب", "تتأكد إن الحساب شغال وإن الوصول آمن قبل أي شغل."],
    ["٢", "الخطة", "خطة الحساب: المجال، المنصة، المنافسين، والمقياس الواحد."],
    ["٣", "الإنتاج", "بحث، سكريبت، تصميم ومونتاج، ثم مراجعة الجودة."],
    ["٤", "النشر والتفاعل", "النشر بعد موافقتك، ثم الرد على التعليقات والمتابعين."],
    ["٥", "التقرير والمراجعة", "تقرير كل ليلة، ومراجعة الأرقام كل أسبوع."],
    ["٦", "الحساب اللي مش بيتحرك", "نعرض عليك الخيارات، والقرار ليك."],
    ["٧", "تحذيرات المنصات", "النشر يقف فورًا لحد ما الحامي يخلّص."],
    ["٨", "التسليم", "تستلم الحساب والأرشيف والأرقام."]
  ]
};

/* status: idle = فاضي، busy = شغال، done = سلّم */
var PEOPLE = [
  {n:"١", name:"مدير التخطيط", carry:"خطة الحساب، الأفكار، الترند، المنافسين، اختيار المجال والمنصة", status:"idle", last:null, date:null},
  {n:"٢", name:"الكاتب", carry:"سكريبت ومقال", status:"idle", last:null, date:null},
  {n:"٣", name:"المصمم والمونتير", carry:"صور، ثامبنيل، فيديو", status:"idle", last:null, date:null},
  {n:"٤", name:"مراجع الجودة", carry:"مراجعة قبل النشر، وأرشيف بمصدره", status:"idle", last:null, date:null},
  {n:"٥", name:"مدير النشر", carry:"النشر، الوصف، الهاشتاج", status:"idle", last:null, date:null},
  {n:"٦", name:"مسؤول التفاعل", carry:"التعليقات والمتابعين", status:"idle", last:null, date:null},
  {n:"٧", name:"الحامي والمراقب", carry:"تحذيرات المنصات، الإيميلات والباسوردات والتحقق", status:"idle", last:null, date:null},
  {n:"٨", name:"مدير الفلوس", carry:"المحاسبة، الأرباح، مواعيد الدفع", status:"idle", last:null, date:null},
  {n:"٩", name:"المحلل", carry:"الأرقام فقط. قرار نكمل ولا نقفل لمحمود", status:"idle", last:null, date:null},
  {n:"١٠", name:"السيلز", carry:"العملاء", status:"idle", last:null, date:null}
];

/* metric: المقياس الواحد، value: null لحد ما يبقى فيه رقم */
var ACCOUNTS = [
  {name:"يوتيوب", metric:"مشاهدات", value:null, updated:null, status:"لسه مش متسلّم للشركة"},
  {name:"فيسبوك", metric:"مشاهدات", value:null, updated:null, status:"لسه مش متسلّم للشركة"},
  {name:"تيك توك", metric:"مشاهدات", value:null, updated:null, status:"لسه مش متسلّم للشركة"},
  {name:"الموقع", metric:"أرباح", value:null, updated:null, status:"لسه مش متسلّم للشركة"}
];

/* الأحدث أولًا. كل تقرير: date + sections [قسم، اللي عمله] */
var REPORTS = [];

/* الأقسام: ids = ترتيب الناس في PEOPLE (من ١)، أول واحد هو المدير. color لكل شخص */
var ZONES = [
  {name:"التخطيط", team:[1]},
  {name:"الإنتاج", team:[4,2,3]},
  {name:"النشر", team:[5,6,7]},
  {name:"الفلوس", team:[8,9,10]}
];
var COLORS = {1:"#5b8def",2:"#e8825a",3:"#b48cf2",4:"#4fc9a4",5:"#f0c75e",6:"#ef6f9a",7:"#4cc2e0",8:"#8bd24f",9:"#f29a4a",10:"#9aa8f0"};
var SKINS = ["#e2b48f","#c98f66","#f0c9a4","#a9744f"];

/* المواضيع: مدير التخطيط بيقترح ٣ كل مرة، من ترند اليوم نفسه.
   plat = المنصة، angle = الزاوية، why = ليه (رقم من الترند)، src = المصدر اللي اتأرشف. */
var TOPIC_BATCHES = [
  [
    {plat:"يوتيوب", angle:"كواليس The Backrooms: إزاي فيديو يوتيوب وصل السينما",
     why:"ترند: يوتيوب حطّه في قايمة ترندات ٢٠٢٦، وفيديوهات Backrooms عدّت ١٥ مليار مشاهدة",
     src:"YouTube Blog، ١ ديسمبر ٢٠٢٦", url:"https://blog.youtube/culture-and-trends/youtube-2026-top-creators-songs-podcasts-trends/"},
    {plat:"تيك توك", angle:"كواليس Spotify Wrapped: مين اللي بيرتب قايمة أغانيك؟",
     why:"ترند: #spotifywrapped عليها ٢٩٣.٩ ألف بوست الأسبوع ده، نمو ١٦.٤ مرة، و٦٣٦.٧ مليون مشاهدة",
     src:"TikTok Creative Center عبر slashloop، ٦ ديسمبر ٢٠٢٦", url:"https://slashloop.dev/tools/tiktok-trends-today/"},
    {plat:"فيسبوك", angle:"كواليس إصابة مبابي قبل ماتش أتلتيك بيلباو",
     why:"ترند: الترند رقم ١ في بحث مصر النهاردة، أكتر من ١٠ آلاف بحث",
     src:"SocialTrends مصر، ٦ ديسمبر ٢٠٢٦", url:"https://socialtrends.app/country/EG"}
  ],
  [
    {plat:"يوتيوب", angle:"كواليس إعلان Vought Rising: إزاي مسلسل جانبي بقى أهم من الأصلي",
     why:"ترند: التريلر ظهر في ترند يوتيوب أمريكا النهاردة أول مرة",
     src:"Trendoday يوتيوب أمريكا، ٦ ديسمبر ٢٠٢٦", url:"https://trendoday.com/youtube/2026/12/06"},
    {plat:"تيك توك", angle:"ورا الكاميرا: إزاي تريند الغدا بقى بيعمل مطاعم مشهورة",
     why:"ترند: #lunchinmycity عليها ٢٧٠.٤ ألف بوست، نمو ٣٥.٧٥ مرة، و٢٣٤.٨ مليون مشاهدة",
     src:"TikTok Creative Center عبر slashloop، ٦ ديسمبر ٢٠٢٦", url:"https://slashloop.dev/tools/tiktok-trends-today/"},
    {plat:"فيسبوك", angle:"كواليس مقطع Minecraft اللي بقى ترند: إزاي فيديو تعدين يوصلك لليوم",
     why:"ترند: «I Explored Beyond the Minecraft Nether» من أول ٣ في ترند يوتيوب أمريكا النهاردة",
     src:"Trendoday يوتيوب أمريكا، ٦ ديسمبر ٢٠٢٦", url:"https://trendoday.com/youtube/2026/12/06"}
  ]
];
