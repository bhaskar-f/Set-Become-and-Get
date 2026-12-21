package in.setbget.app;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNull;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;
import org.junit.Test;

public class SiteFilesTest {
    private static SiteFiles.Site site() {
        Map<String, String> files = new HashMap<>();
        for (String path : Arrays.asList("/index.html", "/tools/index.html", "/tools/compress-pdf/index.html", "/paper.css", "/mock-tests/index.html", "/mock-tests/exam.html"))
            files.put(path, "0".repeat(64));
        List<Pattern> pages = new ArrayList<>();
        for (String source : Arrays.asList("/jobs", "/jobs/:id", "/services/:path*", "/notifications"))
            pages.add(SiteFiles.page(source));
        return new SiteFiles.Site("abcdef12", files, pages, new ArrayList<>(), null);
    }

    @Test
    public void filesAndFoldersAreFound() {
        assertEquals("/index.html", SiteFiles.resolve(site(), "/"));
        assertEquals("/paper.css", SiteFiles.resolve(site(), "/paper.css"));
        assertEquals("/tools/index.html", SiteFiles.resolve(site(), "/tools/"));
        assertEquals("/tools/compress-pdf/index.html", SiteFiles.resolve(site(), "/tools/compress-pdf"));
        assertEquals("/tools/compress-pdf/index.html", SiteFiles.resolve(site(), "/tools/compress-pdf/"));
        assertEquals("/mock-tests/exam.html", SiteFiles.resolve(site(), "/mock-tests/exam.html"));
    }

    @Test
    public void appPagesShowTheHomePage() {
        assertEquals("/index.html", SiteFiles.resolve(site(), "/jobs"));
        assertEquals("/index.html", SiteFiles.resolve(site(), "/jobs/ssc-cgl-2026"));
        assertEquals("/index.html", SiteFiles.resolve(site(), "/services"));
        assertEquals("/index.html", SiteFiles.resolve(site(), "/services/practice"));
        assertEquals("/index.html", SiteFiles.resolve(site(), "/notifications/"));
    }

    @Test
    public void everythingElseGoesToTheNetwork() {
        assertNull(SiteFiles.resolve(site(), "/jobs/a/b"));
        assertNull(SiteFiles.resolve(site(), "/tools/lib/bg/modnet.onnx"));
        assertNull(SiteFiles.resolve(site(), "/connectivity-check.txt"));
        assertNull(SiteFiles.resolve(site(), "/tools/photo-editor"));
        assertNull(SiteFiles.resolve(site(), "/../index.html"));
        assertNull(SiteFiles.resolve(site(), "//index.html"));
        assertNull(SiteFiles.resolve(site(), "/missing.js"));
    }
}
