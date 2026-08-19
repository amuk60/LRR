/** @typedef {{id:string,name:string,category:string,sub_category:string,
 *  lat:number,lng:number,price_level:number,
 *  open_hours:[number,number][],closed_days:string[],tags:string[]}} Restaurant */

const RESTAURANTS = [
  // 한식 (정문 상권)
  { id: 'r001', name: '국밥집 정든', category: '한식', sub_category: '국밥', lat: 37.30050, lng: 127.00050, price_level: 1, open_hours: [[6, 21]], closed_days: [], tags: ['해장', '혼밥', '가성비'] },
  { id: 'r002', name: '24시 소해장국', category: '한식', sub_category: '해장국', lat: 37.30062, lng: 127.00062, price_level: 1, open_hours: [[0, 24]], closed_days: [], tags: ['해장', '24시', '혼밥'] },
  { id: 'r003', name: '형제순대국', category: '한식', sub_category: '순대국', lat: 37.30074, lng: 127.00074, price_level: 1, open_hours: [[7, 22]], closed_days: ['mon'], tags: ['해장', '가성비'] },
  { id: 'r004', name: '왕감자탕', category: '한식', sub_category: '감자탕', lat: 37.30086, lng: 127.00086, price_level: 2, open_hours: [[11, 22]], closed_days: [], tags: ['해장', '매운', '단체석'] },
  { id: 'r005', name: '경기갈비탕', category: '한식', sub_category: '갈비탕', lat: 37.30098, lng: 127.00098, price_level: 2, open_hours: [[10, 21]], closed_days: ['sun'], tags: ['혼밥'] },
  { id: 'r006', name: '광교냉면', category: '한식', sub_category: '냉면', lat: 37.30110, lng: 127.00110, price_level: 2, open_hours: [[11, 20]], closed_days: ['mon'], tags: ['여름한정'] },
  { id: 'r007', name: '골동반가', category: '한식', sub_category: '비빔밥', lat: 37.30122, lng: 127.00122, price_level: 2, open_hours: [[10, 20]], closed_days: [], tags: ['혼밥', '가성비'] },
  { id: 'r008', name: '엄마손백반', category: '한식', sub_category: '백반', lat: 37.30134, lng: 127.00134, price_level: 1, open_hours: [[7, 15]], closed_days: ['sun'], tags: ['가성비', '혼밥'] },
  { id: 'r009', name: '김치찌개명가', category: '한식', sub_category: '김치찌개', lat: 37.30146, lng: 127.00146, price_level: 1, open_hours: [[10, 21]], closed_days: [], tags: ['가성비'] },
  { id: 'r010', name: '시골된장', category: '한식', sub_category: '된장찌개', lat: 37.30158, lng: 127.00158, price_level: 1, open_hours: [[10, 20]], closed_days: ['sun'], tags: ['가성비', '혼밥'] },

  // 고기/구이 (후문 상권) — 양고기 2곳 포함
  { id: 'r011', name: '양꼬치제국', category: '고기', sub_category: '양고기', lat: 37.29750, lng: 126.99750, price_level: 2, open_hours: [[16, 24]], closed_days: [], tags: ['기름진', '단체석', '매운'] },
  { id: 'r012', name: '몽골양꼬치', category: '고기', sub_category: '양고기', lat: 37.29762, lng: 126.99762, price_level: 2, open_hours: [[16, 24]], closed_days: ['mon'], tags: ['기름진', '매운'] },
  { id: 'r013', name: '국민삼겹살', category: '고기', sub_category: '삼겹살', lat: 37.29774, lng: 126.99774, price_level: 2, open_hours: [[11, 23]], closed_days: [], tags: ['기름진', '단체석', '회식'] },
  { id: 'r014', name: '왕곱창집', category: '고기', sub_category: '곱창', lat: 37.29786, lng: 126.99786, price_level: 3, open_hours: [[15, 24]], closed_days: ['sun'], tags: ['기름진', '매운'] },
  { id: 'r015', name: '대구막창', category: '고기', sub_category: '막창', lat: 37.29798, lng: 126.99798, price_level: 2, open_hours: [[16, 23]], closed_days: ['mon'], tags: ['기름진'] },

  // 중식 (후문 상권)
  { id: 'r016', name: '신짜장', category: '중식', sub_category: '짜장면', lat: 37.29810, lng: 126.99810, price_level: 1, open_hours: [[10, 21]], closed_days: [], tags: ['기름진', '혼밥', '가성비'] },
  { id: 'r017', name: '얼큰짬뽕집', category: '중식', sub_category: '짬뽕', lat: 37.29822, lng: 126.99822, price_level: 2, open_hours: [[10, 21]], closed_days: ['mon'], tags: ['매운', '혼밥'] },
  { id: 'r018', name: '마라공방', category: '중식', sub_category: '마라탕', lat: 37.29834, lng: 126.99834, price_level: 2, open_hours: [[10, 22]], closed_days: [], tags: ['매운', '혼밥'] },
  { id: 'r019', name: '훠궈나라', category: '중식', sub_category: '훠궈', lat: 37.29846, lng: 126.99846, price_level: 3, open_hours: [[11, 23]], closed_days: [], tags: ['단체석', '매운'] },
  { id: 'r020', name: '탕수육클럽', category: '중식', sub_category: '탕수육', lat: 37.29858, lng: 126.99858, price_level: 2, open_hours: [[11, 21]], closed_days: ['sun'], tags: ['기름진', '단체석'] },

  // 일식 (광교 상권)
  { id: 'r021', name: '멘야산', category: '일식', sub_category: '라멘', lat: 37.30400, lng: 127.00550, price_level: 2, open_hours: [[11, 21]], closed_days: ['mon'], tags: ['혼밥'] },
  { id: 'r022', name: '스시코', category: '일식', sub_category: '초밥', lat: 37.30415, lng: 127.00565, price_level: 3, open_hours: [[11, 21]], closed_days: ['sun'], tags: ['혼밥', '분위기좋음'] },
  { id: 'r023', name: '돈카츠공방', category: '일식', sub_category: '돈카츠', lat: 37.30430, lng: 127.00580, price_level: 2, open_hours: [[11, 21]], closed_days: [], tags: ['기름진', '혼밥'] },
  { id: 'r024', name: '우동한그릇', category: '일식', sub_category: '우동', lat: 37.30445, lng: 127.00595, price_level: 1, open_hours: [[10, 20]], closed_days: ['tue'], tags: ['혼밥', '가성비'] },
  { id: 'r025', name: '규동이야기', category: '일식', sub_category: '규동', lat: 37.30460, lng: 127.00610, price_level: 1, open_hours: [[10, 21]], closed_days: [], tags: ['혼밥', '가성비'] },

  // 양식 (광교 상권)
  { id: 'r026', name: '파스타공작소', category: '양식', sub_category: '파스타', lat: 37.30475, lng: 127.00625, price_level: 2, open_hours: [[11, 21]], closed_days: ['mon'], tags: ['분위기좋음'] },
  { id: 'r027', name: '화덕피자연구소', category: '양식', sub_category: '피자', lat: 37.30490, lng: 127.00640, price_level: 3, open_hours: [[11, 22]], closed_days: [], tags: ['기름진', '단체석'] },
  { id: 'r028', name: '스테이크하우스', category: '양식', sub_category: '스테이크', lat: 37.30505, lng: 127.00655, price_level: 3, open_hours: [[11, 22]], closed_days: ['sun'], tags: ['분위기좋음', '단체석'] },
  { id: 'r029', name: '리조또바', category: '양식', sub_category: '리조또', lat: 37.30520, lng: 127.00670, price_level: 2, open_hours: [[11, 21]], closed_days: [], tags: ['혼밥'] },

  // 분식 (정문 상권)
  { id: 'r030', name: '매운떡볶이집', category: '분식', sub_category: '떡볶이', lat: 37.30170, lng: 127.00170, price_level: 1, open_hours: [[10, 21]], closed_days: [], tags: ['매운', '가성비', '혼밥'] },
  { id: 'r031', name: '김밥천사', category: '분식', sub_category: '김밥', lat: 37.30182, lng: 127.00182, price_level: 1, open_hours: [[7, 20]], closed_days: [], tags: ['가성비', '혼밥'] },
  { id: 'r032', name: '순대나라', category: '분식', sub_category: '순대', lat: 37.30194, lng: 127.00194, price_level: 1, open_hours: [[10, 21]], closed_days: ['mon'], tags: ['가성비'] },
  { id: 'r033', name: '바삭튀김집', category: '분식', sub_category: '튀김', lat: 37.30206, lng: 127.00206, price_level: 1, open_hours: [[10, 20]], closed_days: [], tags: ['기름진', '가성비'] },

  // 아시안 (광교 상권)
  { id: 'r034', name: '포베트남', category: '아시안', sub_category: '쌀국수', lat: 37.30535, lng: 127.00685, price_level: 2, open_hours: [[10, 21]], closed_days: [], tags: ['혼밥'] },
  { id: 'r035', name: '방콕팟타이', category: '아시안', sub_category: '팟타이', lat: 37.30550, lng: 127.00700, price_level: 2, open_hours: [[11, 21]], closed_days: ['mon'], tags: ['매운'] },
  { id: 'r036', name: '카레전문점', category: '아시안', sub_category: '카레', lat: 37.30565, lng: 127.00715, price_level: 2, open_hours: [[10, 21]], closed_days: [], tags: ['혼밥', '가성비'] },

  // 패스트푸드 (광교 상권)
  { id: 'r037', name: '수제버거집', category: '패스트푸드', sub_category: '버거', lat: 37.30580, lng: 127.00730, price_level: 2, open_hours: [[10, 22]], closed_days: [], tags: ['혼밥', '가성비'] },
  { id: 'r038', name: '바삭치킨', category: '패스트푸드', sub_category: '치킨', lat: 37.30595, lng: 127.00745, price_level: 2, open_hours: [[14, 24]], closed_days: [], tags: ['기름진', '단체석'] },
  { id: 'r039', name: '샌드위치스테이션', category: '패스트푸드', sub_category: '샌드위치', lat: 37.30610, lng: 127.00760, price_level: 1, open_hours: [[7, 20]], closed_days: [], tags: ['혼밥', '가성비'] },

  // 해산물 (광교 상권) — 거부용 카테고리 2곳 이상
  { id: 'r040', name: '싱싱회센터', category: '해산물', sub_category: '회', lat: 37.30625, lng: 127.00775, price_level: 3, open_hours: [[12, 22]], closed_days: ['mon'], tags: ['분위기좋음'] },
  { id: 'r041', name: '시원물회', category: '해산물', sub_category: '물회', lat: 37.30640, lng: 127.00790, price_level: 2, open_hours: [[11, 20]], closed_days: [], tags: ['여름한정', '혼밥'] },
  { id: 'r042', name: '조개찜포차', category: '해산물', sub_category: '조개찜', lat: 37.30655, lng: 127.00805, price_level: 2, open_hours: [[16, 24]], closed_days: [], tags: ['단체석'] },

  // 카페/디저트 (정문 상권)
  { id: 'r043', name: '모닝카페', category: '카페', sub_category: '카페', lat: 37.30218, lng: 127.00218, price_level: 1, open_hours: [[8, 22]], closed_days: [], tags: ['혼밥', '분위기좋음'] },
  { id: 'r044', name: '브레드하우스', category: '카페', sub_category: '베이커리', lat: 37.30230, lng: 127.00230, price_level: 1, open_hours: [[8, 21]], closed_days: [], tags: ['혼밥'] },
  { id: 'r045', name: '디저트공방', category: '카페', sub_category: '디저트', lat: 37.30242, lng: 127.00242, price_level: 2, open_hours: [[10, 21]], closed_days: ['mon'], tags: ['분위기좋음'] },
  { id: 'r046', name: '브런치플레이스', category: '카페', sub_category: '브런치', lat: 37.30254, lng: 127.00254, price_level: 2, open_hours: [[9, 17]], closed_days: ['tue'], tags: ['분위기좋음', '혼밥'] },

  // 야식/포차 (후문 상권)
  { id: 'r047', name: '매운닭발집', category: '야식', sub_category: '닭발', lat: 37.29870, lng: 126.99870, price_level: 2, open_hours: [[17, 24]], closed_days: [], tags: ['매운', '기름진'] },
  { id: 'r048', name: '포차감성', category: '야식', sub_category: '안주', lat: 37.29882, lng: 126.99882, price_level: 2, open_hours: [[18, 24]], closed_days: ['sun'], tags: ['단체석'] },
];

export function getAllRestaurants() {
  return RESTAURANTS;
}
