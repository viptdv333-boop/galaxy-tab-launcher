const path=require('node:path').win32;
const plainText='config conf cfg ini log json jsonl xml yaml yml toml properties env inf srt vtt nfo sql';
const groups={
  photo:'jpg jpeg png bmp webp gif heic avif tif tiff',
  video:'mp4 mkv avi mov webm m4v wmv',
  music:'mp3 wav flac m4a ogg aac opus wma',
  pdf:'pdf',sheet:'xlsx xls ods csv',slides:'ppt pptx odp',
  document:'doc docx odt txt md rtf epub fb2 '+plainText,archive:'zip rar 7z tar gz'
};
const formats=new Map(Object.entries(groups).flatMap(([type,list])=>list.split(' ').map(ext=>[ext,type])));
const homeType=name=>formats.get(path.extname(name).slice(1).toLowerCase());
const fileType=name=>{
  const type=homeType(name);
  return ['pdf','sheet','slides'].includes(type)?'document':type||'file';
};
const textExtensions=new Set(plainText.split(' '));
const textFile=file=>textExtensions.has(path.extname(file).slice(1).toLowerCase());
module.exports={formats,homeType,fileType,textFile};
