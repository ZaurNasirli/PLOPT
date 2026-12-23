import type { Language } from '../i18n/types';

/** Planning methods as the picker and the comparison window show them. The methods themselves live in services/. */
export type MethodGroup = 'main' | 'ai' | 'basic' | 'heuristic' | 'local' | 'meta';

export interface PlanningMethod {
  id: string;
  name: string;
  group: MethodGroup;
  /** 1 to 5 */
  speed: number;
  /** 1 to 5 */
  quality: number;
  /** How it works, and when it fits */
  text: Record<Language, readonly [string, string]>;
}

export const GROUP_LABEL: Record<MethodGroup, string> = {
  main: 'algoMainTitle',
  ai: 'algoAiGroup',
  basic: 'algoCatBasic',
  heuristic: 'algoCatHeuristic',
  local: 'algoCatLocalSearch',
  meta: 'algoCatMetaheuristic',
};

export const PLANNING_METHODS: PlanningMethod[] = [
  {
    id: 'sisr', name: 'SISR', group: 'main', speed: 4, quality: 5,
    text: {
      ru: ['Тысячи раз вынимает соседние магазины из маршрутов и вставляет туда, где путь дешевле.', 'каждый день: обычно меньше километров, чем у SMART, за то же время'],
      az: ['Qonşu mağazaları marşrutlardan minlərlə dəfə çıxarıb yolun daha ucuz olduğu yerə qoyur.', 'hər gün: adətən eyni vaxtda SMART-dan az kilometr'],
      tr: ['Komşu mağazaları rotalardan binlerce kez çıkarıp yolun daha ucuz olduğu yere koyar.', "her gün: genellikle aynı sürede SMART'tan daha az kilometre"],
      en: ['Takes neighbouring stores out of the routes thousands of times and puts them where the road is cheaper.', 'every day: usually fewer kilometres than SMART in the same time'],
    },
  },
  {
    id: 'hgs', name: 'HGS', group: 'main', speed: 3, quality: 5,
    text: {
      ru: ['Держит много хороших планов и соединяет их лучшие части.', 'трудные дни и режим «Качество»: полные машины, много ограничений'],
      az: ['Çoxlu yaxşı planı saxlayır və onların ən yaxşı hissələrini birləşdirir.', 'çətin günlər və «Keyfiyyət» rejimi: dolu maşınlar, çox məhdudiyyət'],
      tr: ['Birçok iyi planı tutar ve en iyi parçalarını birleştirir.', 'zor günler ve «Kalite» modu: dolu araçlar, çok kısıt'],
      en: ['Keeps many good plans and joins their best parts.', 'hard days and the Quality mode: full trucks, many limits'],
    },
  },
  {
    id: 'smart_logistics', name: 'SMART', group: 'main', speed: 5, quality: 4,
    text: {
      ru: ['Делит город на направления, заполняет машины и убирает петли и возвраты.', 'понятные маршруты без лишних крюков за секунды'],
      az: ['Şəhəri istiqamətlərə bölür, maşınları doldurur, dolama və geri qayıtmaları aradan qaldırır.', 'saniyələr içində artıq dolanbacsız, aydın marşrutlar'],
      tr: ['Şehri yönlere böler, araçları doldurur, dolambaçları ve geri dönüşleri ortadan kaldırır.', 'saniyeler içinde gereksiz dolaşma olmadan anlaşılır rotalar'],
      en: ['Splits the city into directions, fills the trucks and removes loops and returns.', 'clear routes without detours in seconds'],
    },
  },
  {
    id: 'ai_mode', name: 'Gemini', group: 'ai', speed: 4, quality: 4,
    text: {
      ru: ['Модель Gemini смотрит на карту заказов, дороги и вместимость машин и предлагает план с объяснением.', 'когда важны ваши пожелания, записанные словами'],
      az: ['Gemini modeli sifarişlərin xəritəsinə, yollara və maşınların tutumuna baxır və izahlı plan təklif edir.', 'istəklərinizi sözlə yazmaq vacib olanda'],
      tr: ['Gemini modeli sipariş haritasına, yollara ve araç kapasitesine bakar, açıklamalı bir plan önerir.', 'isteklerinizi yazıyla anlatmak önemliyse'],
      en: ['The Gemini model looks at the map of orders, the roads and the truck capacity and offers a plan with an explanation.', 'when it matters to put your wishes into words'],
    },
  },
  {
    id: 'savings', name: 'Clarke-Wright (Savings)', group: 'basic', speed: 5, quality: 4,
    text: {
      ru: ['Соединяет магазины попарно там, где это сокращает путь.', 'быстрый план на сотни заказов'],
      az: ['Mağazaları yolu qısaldan yerdə cüt-cüt birləşdirir.', 'yüzlərlə sifariş üçün sürətli plan'],
      tr: ['Mağazaları yolu kısalttığı yerde ikişer ikişer birleştirir.', 'yüzlerce sipariş için hızlı plan'],
      en: ['Joins stores in pairs wherever it shortens the road.', 'a quick plan for hundreds of orders'],
    },
  },
  {
    id: 'ss', name: 'Sequential Savings', group: 'basic', speed: 5, quality: 3,
    text: {
      ru: ['То же соединение, но заполняет машины по одной.', 'когда машин мало'],
      az: ['Eyni birləşdirmə, amma maşınları bir-bir doldurur.', 'maşın az olanda'],
      tr: ['Aynı birleştirme, ama araçları tek tek doldurur.', 'araç az olduğunda'],
      en: ['The same joining, but fills the trucks one by one.', 'when there are few trucks'],
    },
  },
  {
    id: 'sweep', name: 'Sweep', group: 'basic', speed: 5, quality: 3,
    text: {
      ru: ['Делит магазины по направлениям вокруг склада, как стрелка часов.', 'когда магазины лежат вокруг склада со всех сторон'],
      az: ['Mağazaları anbarın ətrafında saat əqrəbi kimi istiqamətlərə bölür.', 'mağazalar anbarın hər tərəfində olanda'],
      tr: ['Mağazaları deponun çevresinde saat ibresi gibi yönlere böler.', 'mağazalar deponun her yanındaysa'],
      en: ['Splits the stores by direction around the depot, like a clock hand.', 'when stores lie on all sides of the depot'],
    },
  },
  {
    id: 'cluster', name: 'Cluster-First, Route-Second', group: 'basic', speed: 5, quality: 4,
    text: {
      ru: ['Сначала собирает соседние магазины в группы, потом строит путь внутри каждой.', 'когда у каждого водителя свой район'],
      az: ['Əvvəl qonşu mağazaları qruplara yığır, sonra hər birinin içində yol qurur.', 'hər sürücünün öz rayonu olanda'],
      tr: ['Önce komşu mağazaları gruplar, sonra her grubun içinde yol kurar.', 'her sürücünün kendi bölgesi varsa'],
      en: ['First gathers neighbouring stores into groups, then builds a road inside each one.', 'when every driver has a district'],
    },
  },
  {
    id: 'nn', name: 'Nearest Neighbor', group: 'basic', speed: 5, quality: 3,
    text: {
      ru: ['Каждый раз едет в ближайший магазин.', 'быстрый черновик'],
      az: ['Hər dəfə ən yaxın mağazaya gedir.', 'sürətli qaralama'],
      tr: ['Her seferinde en yakın mağazaya gider.', 'hızlı taslak'],
      en: ['Always goes to the nearest store.', 'a quick draft'],
    },
  },
  {
    id: 'ni', name: 'Nearest Insertion', group: 'basic', speed: 5, quality: 3,
    text: {
      ru: ['Вставляет ближайший магазин туда, где путь вырастет меньше всего.', 'ровные маршруты без пересечений'],
      az: ['Ən yaxın mağazanı yolun ən az uzandığı yerə qoyur.', 'kəsişməyən hamar marşrutlar'],
      tr: ['En yakın mağazayı yolun en az uzadığı yere koyar.', 'kesişmeyen düzgün rotalar'],
      en: ['Inserts the nearest store where the road grows least.', 'smooth routes that do not cross'],
    },
  },
  {
    id: 'fi', name: 'Farthest Insertion', group: 'basic', speed: 5, quality: 4,
    text: {
      ru: ['Начинает с самых дальних магазинов и вставляет остальные по дороге.', 'когда много дальних магазинов'],
      az: ['Ən uzaq mağazalardan başlayır, qalanlarını yol üstündə əlavə edir.', 'uzaq mağaza çox olanda'],
      tr: ['En uzak mağazalardan başlar, kalanları yol üstünde ekler.', 'uzak mağaza çoksa'],
      en: ['Starts with the farthest stores and adds the rest on the way.', 'when many stores are far away'],
    },
  },
  {
    id: 'sa', name: 'Simulated Annealing', group: 'heuristic', speed: 3, quality: 4,
    text: {
      ru: ['Иногда принимает план похуже, чтобы найти лучший.', 'плотный город, где важен каждый километр'],
      az: ['Daha yaxşısını tapmaq üçün bəzən bir az pis planı da qəbul edir.', 'hər kilometrin vacib olduğu sıx şəhər'],
      tr: ['Daha iyisini bulmak için bazen biraz kötü bir planı da kabul eder.', 'her kilometrenin önemli olduğu yoğun şehir'],
      en: ['Sometimes accepts a worse plan to find a better one.', 'a dense city where every kilometre counts'],
    },
  },
  {
    id: 'grasp', name: 'GRASP', group: 'heuristic', speed: 3, quality: 4,
    text: {
      ru: ['Много раз строит план с долей случая и оставляет лучший.', 'когда магазины разбросаны неравномерно'],
      az: ['Planı dəfələrlə təsadüf payı ilə qurur və ən yaxşısını saxlayır.', 'mağazalar qeyri-bərabər səpələnəndə'],
      tr: ['Planı birçok kez biraz rastgele kurar ve en iyisini saklar.', 'mağazalar düzensiz dağılmışsa'],
      en: ['Builds a plan many times with a bit of chance and keeps the best.', 'when stores are scattered unevenly'],
    },
  },
  {
    id: 'tabu_search', name: 'Tabu Search', group: 'heuristic', speed: 2, quality: 4,
    text: {
      ru: ['Помнит последние ходы и не повторяет их, поэтому идёт дальше.', 'окончательный план, когда есть время'],
      az: ['Son addımları yadda saxlayır, təkrarlamır və buna görə irəli gedir.', 'vaxt olanda yekun plan'],
      tr: ['Son adımları hatırlar, tekrarlamaz ve böylece ilerler.', 'zaman varsa son plan'],
      en: ['Remembers the last moves and does not repeat them, so it gets further.', 'the final plan, when there is time'],
    },
  },
  {
    id: 'genetic_algo', name: 'Genetic Algorithm', group: 'heuristic', speed: 2, quality: 4,
    text: {
      ru: ['Скрещивает много планов и оставляет удачные.', 'когда много машин разного размера'],
      az: ['Çoxlu planı çarpazlaşdırır və uğurlularını saxlayır.', 'müxtəlif ölçülü maşın çox olanda'],
      tr: ['Birçok planı çaprazlar ve başarılı olanları tutar.', 'farklı boyda çok araç varsa'],
      en: ['Crosses many plans and keeps the good ones.', 'when there are many trucks of different sizes'],
    },
  },
  {
    id: 'ls', name: 'Hill Climbing (2-Opt)', group: 'local', speed: 5, quality: 3,
    text: {
      ru: ['Берёт готовый маршрут и распутывает петли.', 'быстро поправить готовый порядок'],
      az: ['Hazır marşrutu götürüb dolaşıqları açır.', 'hazır ardıcıllığı tez düzəltmək'],
      tr: ['Hazır rotayı alır ve dolaşıklıkları çözer.', 'hazır sırayı hızlıca düzeltmek'],
      en: ['Takes a ready route and untangles its loops.', 'fixing a ready order quickly'],
    },
  },
  {
    id: 'vns', name: 'Variable Neighborhood Search', group: 'local', speed: 3, quality: 4,
    text: {
      ru: ['Когда застревает, меняет способ перестановки магазинов.', 'сложные городские маршруты'],
      az: ['İlişib qalanda mağazaların yerdəyişmə üsulunu dəyişir.', 'mürəkkəb şəhər marşrutları'],
      tr: ['Takıldığında mağazaların yer değiştirme yolunu değiştirir.', 'karmaşık şehir rotaları'],
      en: ['When it gets stuck, it changes the way stores are swapped.', 'difficult city routes'],
    },
  },
  {
    id: 'ils', name: 'Iterated Local Search', group: 'local', speed: 3, quality: 4,
    text: {
      ru: ['Встряхивает маршрут и снова его доводит.', 'средние и большие маршруты'],
      az: ['Marşrutu silkələyir və yenidən təkmilləşdirir.', 'orta və böyük marşrutlar'],
      tr: ['Rotayı sarsar ve yeniden iyileştirir.', 'orta ve büyük rotalar'],
      en: ['Shakes the route and polishes it again.', 'medium and large routes'],
    },
  },
  {
    id: 'lns', name: 'Large Neighborhood Search', group: 'local', speed: 2, quality: 4,
    text: {
      ru: ['Вынимает треть заказов и вставляет их заново туда, где выгоднее.', 'когда нужно обойтись меньшим числом машин'],
      az: ['Sifarişlərin üçdə birini çıxarıb daha sərfəli yerə qoyur.', 'daha az maşınla keçinmək lazım olanda'],
      tr: ['Siparişlerin üçte birini çıkarıp daha uygun yere koyar.', 'daha az araçla yetinmek gerektiğinde'],
      en: ['Takes out a third of the orders and puts them back in better places.', 'when you need to manage with fewer trucks'],
    },
  },
  {
    id: 'aco', name: 'Ant Colony Optimization', group: 'meta', speed: 2, quality: 4,
    text: {
      ru: ['Повторяет удачные отрезки пути, как муравьи ходят по следу.', 'густая сеть магазинов'],
      az: ['Qarışqaların izlə getdiyi kimi, uğurlu yol parçalarını təkrarlayır.', 'sıx mağaza şəbəkəsi'],
      tr: ['Karıncaların izi takip ettiği gibi başarılı yol parçalarını tekrarlar.', 'sık mağaza ağı'],
      en: ['Repeats good stretches of road the way ants follow a trail.', 'a dense network of stores'],
    },
  },
  {
    id: 'pso', name: 'Particle Swarm Optimization', group: 'meta', speed: 3, quality: 4,
    text: {
      ru: ['Много планов вместе движутся к лучшему из них.', 'сравнить с другими методами'],
      az: ['Çoxlu plan birlikdə ən yaxşısına doğru hərəkət edir.', 'başqa üsullarla müqayisə etmək'],
      tr: ['Birçok plan birlikte en iyisine doğru hareket eder.', 'başka yöntemlerle karşılaştırmak'],
      en: ['Many plans move together towards the best of them.', 'comparing with other methods'],
    },
  },
  {
    id: 'bco', name: 'Bee Colony Optimization', group: 'meta', speed: 3, quality: 4,
    text: {
      ru: ['Как пчёлы: часть поиска ищет новые места, часть улучшает найденные.', 'несколько отдельных районов или городов'],
      az: ['Arılar kimi: axtarışın bir hissəsi yeni yerlər tapır, bir hissəsi tapılanı yaxşılaşdırır.', 'bir neçə ayrı rayon və ya şəhər'],
      tr: ['Arılar gibi: aramanın bir kısmı yeni yerler bulur, bir kısmı bulunanı iyileştirir.', 'birkaç ayrı bölge veya şehir'],
      en: ['Like bees: part of the search looks for new places, part improves what is found.', 'several separate districts or towns'],
    },
  },
];

export function getPlanningMethod(id: string): PlanningMethod | undefined {
  return PLANNING_METHODS.find(m => m.id === id);
}
