import React, { memo, useId } from "react";
import Markdown from "react-markdown";
import gfm from "remark-gfm";
import math from "remark-math";
import raw from "rehype-raw";
import sanitize, { defaultSchema } from "rehype-sanitize";
import slug from "rehype-slug";
import katex from "rehype-katex";
import "katex/dist/katex.min.css";
import "../styles/markdown.css";

const attributes = {
  ...defaultSchema.attributes,
  code: [["className", /^language-./, "math-inline", "math-display"]],
};

function Image({ src, alt, title }) {
  if (!src || !URL.canParse(src, location.href)) return alt || null;
  // Keep the viewer local: external hosts only receive an explicit visit.
  if (new URL(src, location.href).origin !== location.origin)
    return (
      <a href={src} target="_blank" rel="noopener noreferrer">
        {alt || "Open image"} ↗
      </a>
    );
  return <img src={src} alt={alt || ""} title={title} loading="lazy" />;
}

// Chat refreshes frequently; only reparse messages whose text changed.
export const ChatMarkdown = memo(function ChatMarkdown({ text }) {
  const prefix = `chat-${useId()}-`;
  function Link({ href, children, title, ...props }) {
    if (!href) return <span>{children}</span>;
    if (href.startsWith("#")) {
      // The application owns the URL hash. Keep footnotes inside this message.
      const id = prefix + href.slice(1);
      return (
        <a
          id={props.id}
          href={`#${id}`}
          title={title}
          aria-label={props["aria-label"]}
          onClick={(event) => {
            event.preventDefault();
            document.getElementById(id)?.scrollIntoView({ block: "nearest" });
          }}
        >
          {children}
        </a>
      );
    }
    return (
      <a href={href} title={title} target="_blank" rel="noopener noreferrer">
        {children}
      </a>
    );
  }
  return (
    <div className="chat-markdown">
      <Markdown
        remarkPlugins={[gfm, math]}
        rehypePlugins={[
          raw,
          slug,
          [sanitize, { ...defaultSchema, attributes, clobberPrefix: prefix }],
          [katex, { trust: false, maxSize: 20, maxExpand: 500 }],
        ]}
        components={{ a: Link, img: Image }}
      >
        {text}
      </Markdown>
    </div>
  );
});
