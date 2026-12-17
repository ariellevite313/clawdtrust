// CHEMIN: src/main/java/app/HasardSur.java
// ATTENDU: rien
@WebServlet("/HasardSur")
public class HasardSur extends HttpServlet {
  @Override
  public void doPost(HttpServletRequest request, HttpServletResponse response) throws ServletException, IOException {
    response.setContentType("text/html;charset=UTF-8");
    java.security.SecureRandom sr = java.security.SecureRandom.getInstance("SHA1PRNG");
    String rememberMeKey = Long.toString(sr.nextLong());
  }
}
