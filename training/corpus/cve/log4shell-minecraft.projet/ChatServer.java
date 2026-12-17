import org.apache.logging.log4j.LogManager;
import org.apache.logging.log4j.Logger;
@RestController
public class ChatServer {
  private static final Logger logger = LogManager.getLogger(ChatServer.class);
  @PostMapping("/chat")
  public void message(@RequestParam String player, @RequestParam String text) {
    logger.info("[" + player + "] " + text); // VULN:cmd
  }
}
