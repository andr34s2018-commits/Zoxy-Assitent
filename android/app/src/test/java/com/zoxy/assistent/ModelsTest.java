package com.zoxy.assistent;

import static org.junit.Assert.*;
import java.io.FileInputStream;
import org.junit.Test;

public class ModelsTest {
    private final Models m = new Models(name -> new FileInputStream("src/main/assets/" + name));

    @Test public void models() throws Exception {
        assertTrue(m.calculate("can you calculate 15% of 2,000 please").endsWith("= 300"));
        assertEquals("x = 6", m.calculate("2x + 5 = 17"));
        assertNull(m.calculate("how are you?"));
        assertTrue(m.known("what is a stack").contains("last in"));
        String reply = m.chat("how are you?");
        assertTrue(reply, reply.contains("well"));
        assertEquals(2, m.pictures("draw a woman and a dog").size());
        assertEquals(4096, m.paint(m.pictures("gambar kucing").get(0)).length);
    }
}
