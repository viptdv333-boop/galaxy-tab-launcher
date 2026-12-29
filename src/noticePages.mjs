// One entry point for Settings and Finder. Each direct page returns to its
// caller, while nested pages in the shade preserve their normal back stack.
const pages={
  notifications:{},
  noticeApps:{sources:true},
  noticeFloating:{floating:true},
  noticeRepeat:{repeat:true},
  noticeOrder:{arrange:true},
  noticeQuiet:{quiet:true}
};
export const noticeEntry=key=>Object.hasOwn(pages,key)?pages[key]:null;
