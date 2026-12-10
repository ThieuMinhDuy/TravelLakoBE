import { toSearchKey } from './text.js';

/**
 * Tọa độ trung tâm có sẵn cho danh sách VIETNAM_CITIES (63 tỉnh thành + 17 địa danh du lịch phổ biến).
 * Giúp geocodeCity trả tọa độ ngay mà không phụ thuộc Nominatim (tránh rate-limit 429/403 trên cloud).
 */
const RAW_VIETNAM_CITY_COORDS = {
  'An Giang': { lat: 10.5216, lng: 105.1259 },
  'Bà Rịa - Vũng Tàu': { lat: 10.5417, lng: 107.243 },
  'Bắc Giang': { lat: 21.2819, lng: 106.1975 },
  'Bắc Kạn': { lat: 22.147, lng: 105.8348 },
  'Bạc Liêu': { lat: 9.294, lng: 105.7216 },
  'Bắc Ninh': { lat: 21.1861, lng: 106.0763 },
  'Bến Tre': { lat: 10.2434, lng: 106.3756 },
  'Bình Định': { lat: 13.783, lng: 109.2197 },
  'Bình Dương': { lat: 11.3254, lng: 106.477 },
  'Bình Phước': { lat: 11.7512, lng: 106.7235 },
  'Bình Thuận': { lat: 11.0904, lng: 108.0721 },
  'Cà Mau': { lat: 9.1527, lng: 105.1961 },
  'Cần Thơ': { lat: 10.0452, lng: 105.7469 },
  'Cao Bằng': { lat: 22.6663, lng: 106.2647 },
  'Đà Nẵng': { lat: 16.0544, lng: 108.2022 },
  'Đắk Lắk': { lat: 12.6667, lng: 108.05 },
  'Đắk Nông': { lat: 12.2646, lng: 107.6098 },
  'Điện Biên': { lat: 21.386, lng: 103.023 },
  'Đồng Nai': { lat: 10.9574, lng: 106.8427 },
  'Đồng Tháp': { lat: 10.4938, lng: 105.6882 },
  'Gia Lai': { lat: 13.9833, lng: 108.0 },
  'Hà Giang': { lat: 22.8233, lng: 104.9836 },
  'Hà Nam': { lat: 20.5453, lng: 105.9122 },
  'Hà Nội': { lat: 21.0278, lng: 105.8342 },
  'Hà Tĩnh': { lat: 18.3559, lng: 105.8877 },
  'Hải Dương': { lat: 20.9373, lng: 106.3146 },
  'Hải Phòng': { lat: 20.8449, lng: 106.6881 },
  'Hậu Giang': { lat: 9.7579, lng: 105.6413 },
  'Hòa Bình': { lat: 20.8172, lng: 105.3376 },
  'Hưng Yên': { lat: 20.6464, lng: 106.0511 },
  'Khánh Hòa': { lat: 12.2388, lng: 109.1967 },
  'Kiên Giang': { lat: 10.0125, lng: 105.0809 },
  'Kon Tum': { lat: 14.3498, lng: 108.0005 },
  'Lai Châu': { lat: 22.3862, lng: 103.4703 },
  'Lâm Đồng': { lat: 11.9404, lng: 108.4583 },
  'Lạng Sơn': { lat: 21.8537, lng: 106.7615 },
  'Lào Cai': { lat: 22.4809, lng: 103.9755 },
  'Long An': { lat: 10.5333, lng: 106.4167 },
  'Nam Định': { lat: 20.4388, lng: 106.1621 },
  'Nghệ An': { lat: 18.6796, lng: 105.6813 },
  'Ninh Bình': { lat: 20.2506, lng: 105.9745 },
  'Ninh Thuận': { lat: 11.5752, lng: 108.989 },
  'Phú Thọ': { lat: 21.3227, lng: 105.402 },
  'Phú Yên': { lat: 13.0955, lng: 109.2961 },
  'Quảng Bình': { lat: 17.4689, lng: 106.6223 },
  'Quảng Nam': { lat: 15.5736, lng: 108.474 },
  'Quảng Ngãi': { lat: 15.1214, lng: 108.8044 },
  'Quảng Ninh': { lat: 20.9599, lng: 107.0425 },
  'Quảng Trị': { lat: 16.8163, lng: 107.1003 },
  'Sóc Trăng': { lat: 9.6037, lng: 105.9801 },
  'Sơn La': { lat: 21.3256, lng: 103.9188 },
  'Tây Ninh': { lat: 11.3352, lng: 106.1099 },
  'Thái Bình': { lat: 20.4463, lng: 106.3366 },
  'Thái Nguyên': { lat: 21.5672, lng: 105.8252 },
  'Thanh Hóa': { lat: 19.8067, lng: 105.7852 },
  'Thừa Thiên Huế': { lat: 16.4637, lng: 107.5909 },
  'Tiền Giang': { lat: 10.36, lng: 106.36 },
  'TP. Hồ Chí Minh': { lat: 10.8231, lng: 106.6297 },
  'Trà Vinh': { lat: 9.9347, lng: 106.3453 },
  'Tuyên Quang': { lat: 21.8236, lng: 105.2142 },
  'Vĩnh Long': { lat: 10.2537, lng: 105.9722 },
  'Vĩnh Phúc': { lat: 21.3089, lng: 105.6049 },
  'Yên Bái': { lat: 21.7168, lng: 104.8986 },
  'Phú Quốc': { lat: 10.2899, lng: 103.984 },
  'Hội An': { lat: 15.8801, lng: 108.338 },
  'Nha Trang': { lat: 12.2388, lng: 109.1967 },
  'Đà Lạt': { lat: 11.9404, lng: 108.4583 },
  'Sa Pa': { lat: 22.3364, lng: 103.8438 },
  'Phan Thiết': { lat: 10.9289, lng: 108.1021 },
  'Vũng Tàu': { lat: 10.346, lng: 107.0843 },
  'Quy Nhơn': { lat: 13.783, lng: 109.2197 },
  'Huế': { lat: 16.4637, lng: 107.5909 },
  'Sầm Sơn': { lat: 19.7453, lng: 105.9044 },
  'Đồ Sơn': { lat: 20.7276, lng: 106.7847 },
  'Côn Đảo': { lat: 8.6833, lng: 106.6 },
  'Mũi Né': { lat: 10.9333, lng: 108.2872 },
  'Phan Rang': { lat: 11.5643, lng: 108.9886 },
  'Tuy Hòa': { lat: 13.0955, lng: 109.2961 },
  'Móng Cái': { lat: 21.5247, lng: 107.9662 },
  'Hạ Long': { lat: 20.9599, lng: 107.0425 },
};

const COORDS_BY_KEY = new Map(
  Object.entries(RAW_VIETNAM_CITY_COORDS).map(([name, coords]) => [toSearchKey(name), coords])
);

/**
 * Tra cứu tọa độ có sẵn cho tên thành phố/địa danh Việt Nam (không phân biệt hoa/thường và dấu).
 * @param {string} cityName
 * @returns {{ lat: number, lng: number } | null}
 */
export const getVietnamCityCoords = (cityName) => {
  const key = toSearchKey(cityName);
  if (!key) return null;
  const coords = COORDS_BY_KEY.get(key);
  return coords ? { ...coords } : null;
};
